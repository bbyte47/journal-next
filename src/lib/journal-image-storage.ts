import { isAbsolute, join, relative, resolve } from "node:path";

export const JOURNAL_IMAGE_STORAGE_DIRECTORY = "uploads/journal_images";
export const JOURNAL_IMAGE_STORAGE_ROOT = join(process.cwd(), "public", JOURNAL_IMAGE_STORAGE_DIRECTORY);

export const JOURNAL_IMAGE_ALLOWED_MIME_TYPES = ["image/jpeg", "image/png"] as const;
export const JOURNAL_IMAGE_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const STORAGE_PREFIX = `${JOURNAL_IMAGE_STORAGE_DIRECTORY}/`;

export function normalizeJournalImagePath(imagePath: string): string {
  const trimmedPath = imagePath.trim().replace(/\\/g, "/");
  const withoutLeadingSlash = trimmedPath.replace(/^\/+/, "");
  const withoutStoragePrefix = withoutLeadingSlash.startsWith(STORAGE_PREFIX)
    ? withoutLeadingSlash.slice(STORAGE_PREFIX.length)
    : withoutLeadingSlash;

  return withoutStoragePrefix;
}

export function assertRelativeJournalImagePath(imagePath: string): void {
  const normalizedPath = normalizeJournalImagePath(imagePath);

  if (normalizedPath.length === 0) {
    throw new Error("Image path cannot be empty.");
  }

  if (normalizedPath.includes("://")) {
    throw new Error("Image path must be relative and cannot be an absolute URL.");
  }

  if (normalizedPath.startsWith("/")) {
    throw new Error("Image path must be relative.");
  }

  if (normalizedPath.includes("..")) {
    throw new Error("Image path cannot include parent directory segments.");
  }
}

export function toJournalImagePublicSrc(imagePath: string): string {
  const normalizedPath = normalizeJournalImagePath(imagePath);

  return `/${JOURNAL_IMAGE_STORAGE_DIRECTORY}/${normalizedPath}`;
}

export function resolveJournalImageAbsolutePathIfSafe(imagePath: string): string | null {
  try {
    assertRelativeJournalImagePath(imagePath);
  } catch {
    return null;
  }

  const normalizedPath = normalizeJournalImagePath(imagePath);
  const resolvedStorageRoot = resolve(JOURNAL_IMAGE_STORAGE_ROOT);
  const resolvedImagePath = resolve(JOURNAL_IMAGE_STORAGE_ROOT, normalizedPath);
  const pathWithinStorageRoot = relative(resolvedStorageRoot, resolvedImagePath);

  if (
    pathWithinStorageRoot.length === 0 ||
    pathWithinStorageRoot.startsWith("..") ||
    isAbsolute(pathWithinStorageRoot)
  ) {
    return null;
  }

  return resolvedImagePath;
}
