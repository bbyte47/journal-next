import type Database from "better-sqlite3";
import { INITIAL_JOURNAL_SCHEMA_SQL, initializeJournalSchema } from "../schema/init";

export type MigrationDefinition = {
  filename: string;
  sql: string;
  up: (db: Database.Database) => void;
};

export const initialSchemaMigration: MigrationDefinition = {
  filename: "0001_initial_schema.ts",
  sql: INITIAL_JOURNAL_SCHEMA_SQL,
  up: initializeJournalSchema
};
