import { getDb } from "../client";
import { assertRelativeJournalImagePath, normalizeJournalImagePath } from "../../lib/journal-image-storage";

type JournalImageRow = {
  id: number;
  owner_user_id: number;
  entry_date: string;
  image_path: string;
  created_at: string;
};

export type JournalImage = {
  id: number;
  ownerUserId: number;
  entryDate: string;
  imagePath: string;
  createdAt: string;
};

function toJournalImage(row: JournalImageRow): JournalImage {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    entryDate: row.entry_date,
    imagePath: row.image_path,
    createdAt: row.created_at
  };
}

export function getImagesForDate(ownerUserId: number, entryDate: string): JournalImage[] {
  const db = getDb();

  const rows = db
    .prepare(
      `
        SELECT id, owner_user_id, entry_date, image_path, created_at
        FROM journal_images
        WHERE owner_user_id = ? AND entry_date = ?
        ORDER BY id ASC
      `
    )
    .all(ownerUserId, entryDate) as JournalImageRow[];

  return rows.map(toJournalImage);
}

export function getImageByIdForOwner(imageId: number, ownerUserId: number): JournalImage | null {
  const db = getDb();

  const row = db
    .prepare(
      `
        SELECT id, owner_user_id, entry_date, image_path, created_at
        FROM journal_images
        WHERE id = ? AND owner_user_id = ?
        LIMIT 1
      `
    )
    .get(imageId, ownerUserId) as JournalImageRow | undefined;

  if (!row) {
    return null;
  }

  return toJournalImage(row);
}

export function insertImage(ownerUserId: number, entryDate: string, imagePath: string): number {
  assertRelativeJournalImagePath(imagePath);
  const normalizedImagePath = normalizeJournalImagePath(imagePath);

  const db = getDb();
  db.exec("PRAGMA foreign_keys = ON;");

  const ensureOwnerUserExists = db.prepare(`
    INSERT INTO users (id, email, display_name)
    VALUES (?, NULL, 'Default Owner')
    ON CONFLICT(id) DO NOTHING
  `);

  const ensureEntryExists = db.prepare(`
    INSERT INTO journal_entries (owner_user_id, entry_date, content_html)
    VALUES (?, ?, '')
    ON CONFLICT(owner_user_id, entry_date) DO NOTHING
  `);

  const insertImageMetadata = db.prepare(`
    INSERT INTO journal_images (owner_user_id, entry_date, image_path)
    VALUES (?, ?, ?)
  `);

  const selectInsertedImage = db.prepare(`
    SELECT id
    FROM journal_images
    WHERE owner_user_id = ? AND entry_date = ? AND image_path = ?
    ORDER BY id DESC
    LIMIT 1
  `);

  const runInsert = db.transaction((userId: number, date: string, path: string) => {
    ensureOwnerUserExists.run(userId);
    ensureEntryExists.run(userId, date);
    insertImageMetadata.run(userId, date, path);
    return selectInsertedImage.get(userId, date, path) as { id: number } | undefined;
  });

  const insertedImage = runInsert(ownerUserId, entryDate, normalizedImagePath);
  if (!insertedImage) {
    throw new Error("Failed to insert image metadata.");
  }

  return insertedImage.id;
}

export function deleteImage(imageId: number): void {
  const db = getDb();
  db.exec("PRAGMA foreign_keys = ON;");

  db.prepare(
    `
      DELETE FROM journal_images
      WHERE id = ?
    `
  ).run(imageId);
}

export function deleteImageForOwner(imageId: number, ownerUserId: number): boolean {
  const db = getDb();
  db.exec("PRAGMA foreign_keys = ON;");

  const result = db
    .prepare(
      `
        DELETE FROM journal_images
        WHERE id = ? AND owner_user_id = ?
      `
    )
    .run(imageId, ownerUserId) as { changes?: number };

  return (result.changes ?? 0) > 0;
}
