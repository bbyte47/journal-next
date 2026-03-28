import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "../db/client";
import { initializeJournalSchema } from "../db/schema/init";

type DbRow = Record<string, unknown>;

type SqliteRunResult = {
  lastInsertRowid?: number | bigint;
  changes?: number;
};

type AdminUserRow = {
  id: number;
  email: string | null;
};

type CredentialAccountRow = {
  id: number;
  user_id: number;
  account_id: string;
  password: string | null;
};

type CompleteAdminRow = {
  user_id: number;
  user_email: string;
  credential_id: number;
  credential_password: string | null;
};

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} must be set`);
  }

  return value;
}

function resolveAuthCookiePolicy(authUrlValue: string): {
  useSecureCookies: boolean;
  sameSite: "lax" | "strict";
} {
  const parsedAuthUrl = new URL(authUrlValue);
  const hostname = parsedAuthUrl.hostname.toLowerCase();
  const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  const isProduction = process.env.NODE_ENV === "production";
  const useSecureCookies = !isLocalhost && (isProduction || parsedAuthUrl.protocol === "https:");

  return {
    useSecureCookies,
    sameSite: useSecureCookies ? "strict" : "lax"
  };
}

function ensureAuthSchema(): void {
  const db = getDb();
  initializeJournalSchema(db as never);

  const userColumns = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const userColumnSet = new Set(userColumns.map((column) => column.name));

  if (!userColumnSet.has("email_verified")) {
    db.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;");
  }

  if (!userColumnSet.has("image")) {
    db.exec("ALTER TABLE users ADD COLUMN image TEXT;");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      token TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(token)
    );

    CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id
      ON auth_sessions(user_id);

    CREATE TABLE IF NOT EXISTS auth_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT NOT NULL,
      provider_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      access_token TEXT,
      refresh_token TEXT,
      id_token TEXT,
      access_token_expires_at TEXT,
      refresh_token_expires_at TEXT,
      scope TEXT,
      password TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(provider_id, account_id)
    );

    CREATE INDEX IF NOT EXISTS idx_auth_accounts_user_id
      ON auth_accounts(user_id);

    CREATE TABLE IF NOT EXISTS auth_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identifier TEXT NOT NULL,
      value TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_verifications_identifier_value
      ON auth_verifications(identifier, value);
  `);
}

async function createAdminIfMissing(forcePasswordReset = false): Promise<void> {
  ensureAuthSchema();

  const db = getDb();
  const adminEmail = getRequiredEnv("ADMIN_EMAIL").toLowerCase();
  const completeAdmin = db
    .prepare(
      `
        SELECT
          u.id AS user_id,
          u.email AS user_email,
          a.id AS credential_id,
          a.password AS credential_password
        FROM users AS u
        INNER JOIN auth_accounts AS a
          ON a.user_id = u.id
        WHERE LOWER(TRIM(COALESCE(u.email, ''))) = ?
          AND a.provider_id = 'credential'
          AND a.account_id = ?
        LIMIT 1
      `
    )
    .get(adminEmail, adminEmail) as CompleteAdminRow | undefined;

  if (!forcePasswordReset && completeAdmin && (completeAdmin.credential_password?.trim().length ?? 0) > 0) {
    return;
  }

  const adminPassword = getRequiredEnv("ADMIN_PASSWORD");
  const passwordHash = await hashPassword(adminPassword);

  const selectAdminUser = db.prepare(
    `
      SELECT id, email
      FROM users
      WHERE LOWER(TRIM(COALESCE(email, ''))) = ?
      LIMIT 1
    `
  );
  const selectBrokenPlaceholderUser = db.prepare(
    `
      SELECT id, email
      FROM users
      WHERE TRIM(COALESCE(email, '')) = ''
      ORDER BY id ASC
      LIMIT 1
    `
  );
  const insertAdminUser = db.prepare(
    `
      INSERT INTO users (email, display_name, email_verified, image)
      VALUES (?, 'Admin', 1, NULL)
    `
  );
  const updateAdminUser = db.prepare(
    `
      UPDATE users
      SET email = ?,
          display_name = 'Admin',
          email_verified = 1,
          image = NULL,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
    `
  );
  const upsertCredentialAccount = db.prepare(
    `
      INSERT INTO auth_accounts (account_id, provider_id, user_id, password)
      VALUES (?, 'credential', ?, ?)
      ON CONFLICT(provider_id, account_id)
      DO UPDATE SET
        user_id = excluded.user_id,
        password = excluded.password,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    `
  );
  const selectUserCredentialAccount = db.prepare(
    `
      SELECT id, user_id, account_id, password
      FROM auth_accounts
      WHERE user_id = ?
        AND provider_id = 'credential'
      ORDER BY id ASC
      LIMIT 1
    `
  );
  const updateCredentialAccount = db.prepare(
    `
      UPDATE auth_accounts
      SET account_id = ?,
          password = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
    `
  );
  const deleteExtraCredentialAccounts = db.prepare(
    `
      DELETE FROM auth_accounts
      WHERE user_id = ?
        AND provider_id = 'credential'
        AND account_id <> ?
    `
  );

  const runSeed = db.transaction((email: string, hashedPassword: string, shouldForcePasswordReset: boolean) => {
    const existingAdminUser = selectAdminUser.get(email) as AdminUserRow | undefined;
    const placeholderUser = selectBrokenPlaceholderUser.get() as AdminUserRow | undefined;

    let adminUserId: number;
    if (existingAdminUser) {
      adminUserId = existingAdminUser.id;
      updateAdminUser.run(email, adminUserId);
    } else if (placeholderUser) {
      adminUserId = placeholderUser.id;
      updateAdminUser.run(email, adminUserId);
    } else {
      const inserted = insertAdminUser.run(email) as SqliteRunResult;
      adminUserId = Number(inserted.lastInsertRowid);
      if (!Number.isInteger(adminUserId) || adminUserId <= 0) {
        throw new Error("Failed to create admin user");
      }
    }

    upsertCredentialAccount.run(email, adminUserId, hashedPassword);

    const credentialAccount = selectUserCredentialAccount.get(adminUserId) as CredentialAccountRow | undefined;
    if (!credentialAccount) {
      throw new Error("Failed to create admin credential account");
    }

    if (
      shouldForcePasswordReset ||
      credentialAccount.account_id !== email ||
      (credentialAccount.password?.trim().length ?? 0) === 0
    ) {
      updateCredentialAccount.run(email, hashedPassword, credentialAccount.id);
    }

    deleteExtraCredentialAccounts.run(adminUserId, email);
  });

  runSeed(adminEmail, passwordHash, forcePasswordReset);
}

let seedPromise: Promise<void> | null = null;

export function ensureAdminUser(): Promise<void> {
  if (!seedPromise) {
    seedPromise = createAdminIfMissing().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }

  return seedPromise;
}

export const ensureAdminUserSeeded = ensureAdminUser;

export async function reseedAdminUser(): Promise<void> {
  await createAdminIfMissing(true);
}

const betterAuthUrl = getRequiredEnv("BETTER_AUTH_URL");
const cookiePolicy = resolveAuthCookiePolicy(betterAuthUrl);

export const auth = betterAuth({
  secret: getRequiredEnv("BETTER_AUTH_SECRET"),
  baseURL: betterAuthUrl,
  database: getDb() as never,
  emailAndPassword: {
    enabled: true,
    disableSignUp: true
  },
  user: {
    modelName: "users",
    fields: {
      name: "display_name",
      emailVerified: "email_verified",
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  },
  session: {
    modelName: "auth_sessions",
    fields: {
      userId: "user_id",
      expiresAt: "expires_at",
      ipAddress: "ip_address",
      userAgent: "user_agent",
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  },
  account: {
    modelName: "auth_accounts",
    fields: {
      accountId: "account_id",
      providerId: "provider_id",
      userId: "user_id",
      accessToken: "access_token",
      refreshToken: "refresh_token",
      idToken: "id_token",
      accessTokenExpiresAt: "access_token_expires_at",
      refreshTokenExpiresAt: "refresh_token_expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  },
  verification: {
    modelName: "auth_verifications",
    fields: {
      expiresAt: "expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  },
  advanced: {
    useSecureCookies: cookiePolicy.useSecureCookies,
    database: {
      generateId: false
    },
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: cookiePolicy.sameSite,
      secure: cookiePolicy.useSecureCookies,
      path: "/"
    }
  },
  plugins: [nextCookies()]
});
