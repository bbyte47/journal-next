import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  JOURNAL_IMAGE_ALLOWED_MIME_TYPES,
  JOURNAL_IMAGE_MAX_FILE_SIZE_BYTES,
  JOURNAL_IMAGE_STORAGE_ROOT
} from "./journal-image-storage";

export type JournalImageUploadErrorCode =
  | "missing_file"
  | "invalid_mime_type"
  | "file_too_large"
  | "file_write_failed";

const MIME_TYPE_TO_EXTENSION: Record<(typeof JOURNAL_IMAGE_ALLOWED_MIME_TYPES)[number], string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png"
};

export function isAllowedJournalImageMimeType(mimeType: string): mimeType is (typeof JOURNAL_IMAGE_ALLOWED_MIME_TYPES)[number] {
  return JOURNAL_IMAGE_ALLOWED_MIME_TYPES.includes(mimeType as (typeof JOURNAL_IMAGE_ALLOWED_MIME_TYPES)[number]);
}

export function validateJournalImageUpload(file: File | null): JournalImageUploadErrorCode | null {
  if (!file || file.size === 0) {
    return "missing_file";
  }

  if (!isAllowedJournalImageMimeType(file.type)) {
    return "invalid_mime_type";
  }

  if (file.size > JOURNAL_IMAGE_MAX_FILE_SIZE_BYTES) {
    return "file_too_large";
  }

  return null;
}

export async function persistJournalImageUpload(file: File, entryDate: string): Promise<string> {
  if (!isAllowedJournalImageMimeType(file.type)) {
    throw new Error("Unsupported image MIME type.");
  }

  const extension = MIME_TYPE_TO_EXTENSION[file.type];
  const relativePath = `${entryDate}-${randomUUID()}${extension}`;
  const absolutePath = join(JOURNAL_IMAGE_STORAGE_ROOT, relativePath);

  await mkdir(JOURNAL_IMAGE_STORAGE_ROOT, { recursive: true });
  await writeFile(absolutePath, Buffer.from(await file.arrayBuffer()));

  return relativePath;
}
