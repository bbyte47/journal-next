import { createHash } from "node:crypto";
import { getDatabasePath, getDb } from "../src/db/client";
import { MIGRATIONS } from "../src/db/migrations";

type AppliedMigrationRow = {
  checksum: string;
};

function checksumFor(sql: string): string {
  return createHash("sha256").update(sql).digest("hex");
}

function ensureMigrationLedger(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      filename TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
}

function runMigrations(): void {
  const db = getDb();
  db.exec("PRAGMA foreign_keys = ON;");
  ensureMigrationLedger();

  const selectApplied = db.prepare("SELECT checksum FROM _migrations WHERE filename = ?");
  const insertApplied = db.prepare(
    "INSERT INTO _migrations (filename, checksum, applied_at) VALUES (?, ?, ?)"
  );

  let appliedCount = 0;
  let skippedCount = 0;

  for (const migration of MIGRATIONS) {
    const checksum = checksumFor(migration.sql);
    const existing = selectApplied.get(migration.filename) as AppliedMigrationRow | undefined;

    if (existing) {
      if (existing.checksum !== checksum) {
        throw new Error(
          `Migration checksum mismatch for ${migration.filename}. Existing: ${existing.checksum}, current: ${checksum}`
        );
      }

      skippedCount += 1;
      continue;
    }

    const applyMigration = db.transaction(() => {
      migration.up(db);
      insertApplied.run(migration.filename, checksum, new Date().toISOString());
    });

    applyMigration();
    appliedCount += 1;
  }

  console.log(`Database: ${getDatabasePath()}`);
  console.log(`Applied migrations: ${appliedCount}`);
  console.log(`Already applied: ${skippedCount}`);
}
runMigrations();
