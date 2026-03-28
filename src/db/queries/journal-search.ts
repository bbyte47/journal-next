import { getDb } from "../client";

const DEFAULT_OWNER_USER_ID = 1;
const DEFAULT_RESULT_LIMIT = 20;
const MAX_RESULT_LIMIT = 100;
const SNIPPET_MAX_LENGTH = 180;
const SNIPPET_CONTEXT_RADIUS = 72;

type JournalSearchRow = {
  entry_date: string;
  content_html: string;
};

export type JournalEntrySearchResult = {
  entryDate: string;
  dateParam: string;
  entryHref: string;
  snippet: string;
};

export type JournalSearchQueryNormalization = {
  normalizedInput: string;
  sqliteLikePattern: string;
  snippetProbe: string | null;
};

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function escapeForSqliteLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function normalizeSnippetText(contentHtml: string): string {
  return normalizeWhitespace(
    contentHtml
      .replace(/\r\n/g, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6)>/gi, "\n")
      .replace(/<[^>]*>/g, " ")
  );
}

function buildSnippet(contentHtml: string, snippetProbe: string | null): string {
  const normalizedContent = normalizeSnippetText(contentHtml);
  if (!normalizedContent) {
    return "";
  }

  const fallbackSnippet =
    normalizedContent.length <= SNIPPET_MAX_LENGTH
      ? normalizedContent
      : `${normalizedContent.slice(0, SNIPPET_MAX_LENGTH).trimEnd()}…`;

  if (!snippetProbe) {
    return fallbackSnippet;
  }

  const lowerContent = normalizedContent.toLowerCase();
  const lowerProbe = snippetProbe.toLowerCase();
  const matchIndex = lowerContent.indexOf(lowerProbe);

  if (matchIndex < 0) {
    return fallbackSnippet;
  }

  const start = Math.max(0, matchIndex - SNIPPET_CONTEXT_RADIUS);
  const end = Math.min(normalizedContent.length, start + SNIPPET_MAX_LENGTH);
  let snippet = normalizedContent.slice(start, end).trim();

  if (start > 0) {
    snippet = `…${snippet}`;
  }

  if (end < normalizedContent.length) {
    snippet = `${snippet}…`;
  }

  return snippet;
}

function normalizeResultLimit(limit: number | undefined): number {
  if (!Number.isInteger(limit) || typeof limit !== "number") {
    return DEFAULT_RESULT_LIMIT;
  }

  return Math.min(Math.max(limit, 1), MAX_RESULT_LIMIT);
}

export function normalizeJournalSearchQuery(rawQuery: string): JournalSearchQueryNormalization | null {
  const normalizedInput = normalizeWhitespace(rawQuery);
  if (!normalizedInput) {
    return null;
  }

  let wildcardSeen = false;
  let sqliteLikePattern = "";

  for (const character of normalizedInput) {
    if (character === "*") {
      wildcardSeen = true;
      sqliteLikePattern += "%";
      continue;
    }

    sqliteLikePattern += escapeForSqliteLike(character);
  }

  if (!wildcardSeen) {
    sqliteLikePattern = `%${sqliteLikePattern}%`;
  } else {
    if (!sqliteLikePattern.startsWith("%")) {
      sqliteLikePattern = `%${sqliteLikePattern}`;
    }

    if (!sqliteLikePattern.endsWith("%")) {
      sqliteLikePattern = `${sqliteLikePattern}%`;
    }
  }

  const snippetProbe =
    normalizedInput
      .split("*")
      .map((segment) => segment.trim())
      .find((segment) => segment.length > 0) ?? null;

  return {
    normalizedInput,
    sqliteLikePattern,
    snippetProbe
  };
}

export function searchJournalEntries(
  rawQuery: string,
  options?: { ownerUserId?: number; limit?: number }
): JournalEntrySearchResult[] {
  const normalizedQuery = normalizeJournalSearchQuery(rawQuery);
  if (!normalizedQuery) {
    return [];
  }

  const ownerUserId = options?.ownerUserId ?? DEFAULT_OWNER_USER_ID;
  const limit = normalizeResultLimit(options?.limit);
  const db = getDb();

  const rows = db
    .prepare(
      `
        SELECT entry_date, content_html
        FROM journal_entries
        WHERE owner_user_id = ?
          AND content_html <> ''
          AND LOWER(content_html) LIKE LOWER(?) ESCAPE '\\'
        ORDER BY entry_date DESC
        LIMIT ?
      `
    )
    .all(ownerUserId, normalizedQuery.sqliteLikePattern, limit) as JournalSearchRow[];

  return rows.map((row) => ({
    entryDate: row.entry_date,
    dateParam: row.entry_date,
    entryHref: `/journal/${row.entry_date}`,
    snippet: buildSnippet(row.content_html, normalizedQuery.snippetProbe)
  }));
}
