import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join } from "node:path";

const DEFAULT_DATABASE_PATH = "data/journal-next.db";
const runtimeRequire = createRequire(import.meta.url);

type DbStatement = {
  get: (...params: unknown[]) => unknown;
  run: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown;
};

type DbClient = {
  exec: (sql: string) => unknown;
  prepare: (sql: string) => DbStatement;
  transaction: <T extends (...args: unknown[]) => unknown>(fn: T) => T;
};

function resolveDatabasePath(): string {
  const configuredPath = process.env.DATABASE_PATH?.trim();
  const databasePath = configuredPath && configuredPath.length > 0 ? configuredPath : DEFAULT_DATABASE_PATH;

  if (isAbsolute(databasePath)) {
    return databasePath;
  }

  return join(process.cwd(), databasePath);
}

const resolvedDatabasePath = resolveDatabasePath();
let db: DbClient | null = null;

function createDatabaseConnection(databasePath: string): DbClient {
  if (typeof Bun !== "undefined") {
    const { Database } = runtimeRequire("bun:sqlite") as {
      Database: new (filename: string) => DbClient;
    };

    return new Database(databasePath);
  }

  const BetterSqlite3 = runtimeRequire("better-sqlite3") as {
    new (filename: string): DbClient;
  };

  return new BetterSqlite3(databasePath);
}

export function getDb(): DbClient {
  if (db) {
    return db;
  }

  mkdirSync(dirname(resolvedDatabasePath), { recursive: true });
  db = createDatabaseConnection(resolvedDatabasePath);
  db.exec("PRAGMA journal_mode = WAL;");
  return db;
}

export function checkDatabaseConnection(): boolean {
  const row = getDb().prepare("SELECT 1 AS is_connected").get() as { is_connected: number };
  return row.is_connected === 1;
}

export function getDatabasePath(): string {
  return resolvedDatabasePath;
}
