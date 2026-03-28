import { getDb } from "../client";
import { getImagesForDate } from "./journal-images";
import { toJournalImagePublicSrc } from "../../lib/journal-image-storage";

const DEFAULT_OWNER_USER_ID = 1;

type JournalEntryRow = {
  content_html: string;
};

export type JournalPageEntry = {
  bodyContent: string;
  images: Array<{ id: number; src: string; alt: string }>;
};

function buildEmptyEntry(): JournalPageEntry {
  return {
    bodyContent: "",
    images: []
  };
}

function toUnifiedBodyText(contentHtml: string): string {
  return contentHtml
    .replace(/\r\n/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function getJournalEntryForDate(dateParam: string, ownerUserId = DEFAULT_OWNER_USER_ID): JournalPageEntry {
  const db = getDb();
  const entryRow = db
    .prepare(
      `
        SELECT content_html
        FROM journal_entries
        WHERE owner_user_id = ? AND entry_date = ?
        LIMIT 1
      `
    )
    .get(ownerUserId, dateParam) as JournalEntryRow | undefined;

  if (!entryRow) {
    return buildEmptyEntry();
  }

  const imageRows = getImagesForDate(ownerUserId, dateParam);

  return {
    bodyContent: toUnifiedBodyText(entryRow.content_html),
    images: imageRows.map((image, index) => ({
      id: image.id,
      src: toJournalImagePublicSrc(image.imagePath),
      alt: `Journal image ${index + 1} for ${dateParam}`
    }))
  };
}

export function upsertJournalEntryForDate(
  dateParam: string,
  contentHtml: string,
  ownerUserId = DEFAULT_OWNER_USER_ID
): void {
  const db = getDb();
  db.exec("PRAGMA foreign_keys = ON;");

  const ensureOwnerUserExists = db.prepare(`
    INSERT INTO users (id, email, display_name)
    VALUES (?, NULL, 'Default Owner')
    ON CONFLICT(id) DO NOTHING
  `);

  const upsertEntry = db.prepare(`
    INSERT INTO journal_entries (owner_user_id, entry_date, content_html)
    VALUES (?, ?, ?)
    ON CONFLICT(owner_user_id, entry_date)
    DO UPDATE SET
      content_html = excluded.content_html,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  `);

  const runUpsert = db.transaction((entryDate: string, entryContentHtml: string) => {
    ensureOwnerUserExists.run(ownerUserId);
    upsertEntry.run(ownerUserId, entryDate, entryContentHtml);
  });

  runUpsert(dateParam, contentHtml);
}
