import { getDatabasePath, getDb } from "../src/db/client";
import { reseedAdminUser } from "../src/lib/auth";

type CountRow = { count: number };

type AdminUserRow = {
  id: number;
  email: string | null;
  display_name: string | null;
  email_verified?: number;
};

type AdminAccountRow = {
  id: number;
  user_id: number;
  account_id: string;
  provider_id: string;
  password_length: number;
};

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} must be set`);
  }

  return value;
}

async function run(): Promise<void> {
  const adminEmail = getRequiredEnv("ADMIN_EMAIL").toLowerCase();
  getRequiredEnv("ADMIN_PASSWORD");

  const databasePath = getDatabasePath();
  console.log(`Database: ${databasePath}`);

  await reseedAdminUser();

  const db = getDb();
  const users = db
    .prepare(
      `
        SELECT id, email, display_name, email_verified
        FROM users
        WHERE LOWER(TRIM(COALESCE(email, ''))) = ?
        ORDER BY id ASC
      `
    )
    .all(adminEmail) as AdminUserRow[];

  const accounts = db
    .prepare(
      `
        SELECT id, user_id, account_id, provider_id, LENGTH(COALESCE(password, '')) AS password_length
        FROM auth_accounts
        WHERE provider_id = 'credential' AND account_id = ?
        ORDER BY id ASC
      `
    )
    .all(adminEmail) as AdminAccountRow[];

  const totalUsers = db.prepare("SELECT COUNT(*) AS count FROM users").get() as CountRow;
  const totalCredentialAccounts = db
    .prepare("SELECT COUNT(*) AS count FROM auth_accounts WHERE provider_id = 'credential'")
    .get() as CountRow;

  const user = users[0];
  const account = accounts[0];

  const isValid =
    users.length === 1 &&
    accounts.length === 1 &&
    user &&
    account &&
    account.user_id === user.id &&
    account.password_length > 0;

  console.log(`Users table rows: ${totalUsers.count}`);
  console.log(`Credential account rows: ${totalCredentialAccounts.count}`);
  console.log(`Admin user rows matching ADMIN_EMAIL: ${users.length}`);
  console.log(`Admin credential rows matching ADMIN_EMAIL: ${accounts.length}`);

  if (!isValid) {
    throw new Error("Admin reseed validation failed: admin user/account state is not valid.");
  }

  console.log(`Admin user id: ${user.id}`);
  console.log("Admin reseed completed successfully.");
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
