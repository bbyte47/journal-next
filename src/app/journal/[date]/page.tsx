import { unlink } from "node:fs/promises";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { ImageDeleteButton } from "../../../components/journal/ImageDeleteButton";
import { JumpToDateForm } from "../../../components/journal/JumpToDateForm";
import { deleteImageForOwner, getImageByIdForOwner, insertImage } from "../../../db/queries/journal-images";
import { getJournalEntryForDate, upsertJournalEntryForDate } from "../../../db/queries/journal-entry";
import { searchJournalEntries } from "../../../db/queries/journal-search";
import {
  type JournalImageUploadErrorCode,
  persistJournalImageUpload,
  validateJournalImageUpload
} from "../../../lib/journal-image-upload";
import {
  JOURNAL_IMAGE_ALLOWED_MIME_TYPES,
  JOURNAL_IMAGE_MAX_FILE_SIZE_BYTES,
  resolveJournalImageAbsolutePathIfSafe
} from "../../../lib/journal-image-storage";
import {
  addDaysUtc,
  formatDisplayDateUtc,
  formatRouteDateUtc,
  parseDateParam,
  todayDateParam
} from "../../../lib/journal-date";
import { requireServerSession } from "../../../lib/session";

const DEFAULT_OWNER_USER_ID = 1;
const ACCEPTED_IMAGE_MIME_TYPES = JOURNAL_IMAGE_ALLOWED_MIME_TYPES.join(",");

type JournalDatePageProps = {
  params: Promise<{ date: string }>;
  searchParams?: Promise<{
    edit?: string | string[];
    copyPrevious?: string | string[];
    upload?: string | string[];
    uploadError?: string | string[];
    search?: string | string[];
    jumpDate?: string | string[];
  }>;
};

function isEditModeFlag(editParam: string | string[] | undefined): boolean {
  if (Array.isArray(editParam)) {
    return editParam.includes("1");
  }

  return editParam === "1";
}

function isCopyPreviousFlag(copyPreviousParam: string | string[] | undefined): boolean {
  if (Array.isArray(copyPreviousParam)) {
    return copyPreviousParam.includes("1");
  }

  return copyPreviousParam === "1";
}

function readSingleQueryValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

function parseUploadErrorCode(
  value: string | string[] | undefined
): JournalImageUploadErrorCode | null {
  const normalizedValue = readSingleQueryValue(value);
  if (!normalizedValue) {
    return null;
  }

  switch (normalizedValue) {
    case "missing_file":
    case "invalid_mime_type":
    case "file_too_large":
    case "file_write_failed":
      return normalizedValue;
    default:
      return null;
  }
}

function buildUploadRedirectPath(
  dateParam: string,
  options: { editMode: boolean; copyPrevious: boolean; uploadSuccess?: boolean; uploadError?: JournalImageUploadErrorCode }
): string {
  const query = new URLSearchParams();
  if (options.editMode) {
    query.set("edit", "1");
  }

  if (options.editMode && options.copyPrevious) {
    query.set("copyPrevious", "1");
  }

  if (options.uploadSuccess) {
    query.set("upload", "1");
  }

  if (options.uploadError) {
    query.set("uploadError", options.uploadError);
  }

  const queryString = query.toString();
  if (!queryString) {
    return `/journal/${dateParam}`;
  }

  return `/journal/${dateParam}?${queryString}`;
}

function buildJournalDateHref(
  dateParam: string,
  options?: { searchQuery?: string; editMode?: boolean; copyPrevious?: boolean }
): string {
  const query = new URLSearchParams();
  const normalizedSearch = options?.searchQuery?.trim();

  if (normalizedSearch) {
    query.set("search", normalizedSearch);
  }

  if (options?.editMode) {
    query.set("edit", "1");
  }

  if (options?.editMode && options?.copyPrevious) {
    query.set("copyPrevious", "1");
  }

  const queryString = query.toString();
  if (!queryString) {
    return `/journal/${dateParam}`;
  }

  return `/journal/${dateParam}?${queryString}`;
}

function formatUploadErrorMessage(errorCode: JournalImageUploadErrorCode): string {
  switch (errorCode) {
    case "missing_file":
      return "Please choose an image before clicking Add Picture.";
    case "invalid_mime_type":
      return "Only JPEG and PNG images are allowed.";
    case "file_too_large":
      return `Image is too large. Maximum size is ${Math.floor(JOURNAL_IMAGE_MAX_FILE_SIZE_BYTES / (1024 * 1024))}MB.`;
    case "file_write_failed":
      return "Upload failed while saving the image. Please try again.";
    default:
      return "Upload failed. Please try again.";
  }
}

function parsePositiveInteger(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const parsedValue = Number.parseInt(value, 10);
  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    return null;
  }

  return parsedValue;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildHighlightTerms(searchQuery: string): string[] {
  const uniqueTerms = new Set<string>();
  const wildcardSegments = searchQuery.split("*");

  for (const segment of wildcardSegments) {
    for (const term of segment.split(/\s+/)) {
      const normalizedTerm = term.trim().toLowerCase();
      if (normalizedTerm.length > 0) {
        uniqueTerms.add(normalizedTerm);
      }
    }
  }

  return Array.from(uniqueTerms).sort((left, right) => right.length - left.length);
}

function highlightText(value: string, terms: string[], keyPrefix: string): ReactNode {
  if (!value || terms.length === 0) {
    return value;
  }

  const pattern = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");
  const segments = value.split(pattern);

  if (segments.length <= 1) {
    return value;
  }

  return segments.map((segment, index) => {
    if (segment.length === 0) {
      return null;
    }

    const isMatch = terms.some((term) => term.toLowerCase() === segment.toLowerCase());
    if (!isMatch) {
      return segment;
    }

    return (
      <mark key={`${keyPrefix}-${index}`} className="entry-highlight">
        {segment}
      </mark>
    );
  });
}

function highlightNode(node: ReactNode, terms: string[], keyPrefix = "entry"): ReactNode {
  if (typeof node === "string") {
    return highlightText(node, terms, keyPrefix);
  }

  if (typeof node === "number" || typeof node === "boolean" || node === null || node === undefined) {
    return node;
  }

  if (Array.isArray(node)) {
    return node.map((child, index) => highlightNode(child, terms, `${keyPrefix}-${index}`));
  }

  if (isValidElement(node)) {
    const element = node as ReactElement<{ children?: ReactNode }>;
    if (!element.props || element.props.children === undefined) {
      return node;
    }

    return cloneElement(element, {
      children: highlightNode(element.props.children, terms, keyPrefix)
    });
  }

  return node;
}

export default async function JournalDatePage({ params, searchParams }: JournalDatePageProps) {
  await requireServerSession();

  const { date: dateParam } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const selectedDate = parseDateParam(dateParam);

  if (!selectedDate) {
    notFound();
  }

  const displayDate = formatDisplayDateUtc(selectedDate);
  const previousDateParam = formatRouteDateUtc(addDaysUtc(selectedDate, -1));
  const nextDateParam = formatRouteDateUtc(addDaysUtc(selectedDate, 1));
  const todayParam = todayDateParam();
  const isTodaySelected = dateParam === todayParam;
  const isEditMode = isEditModeFlag(resolvedSearchParams?.edit);
  const shouldCopyPrevious = isEditMode && isCopyPreviousFlag(resolvedSearchParams?.copyPrevious);
  const uploadSuccessful = readSingleQueryValue(resolvedSearchParams?.upload) === "1";
  const uploadError = parseUploadErrorCode(resolvedSearchParams?.uploadError);
  const searchQuery = readSingleQueryValue(resolvedSearchParams?.search) ?? "";
  const jumpDate = readSingleQueryValue(resolvedSearchParams?.jumpDate);
  const hasSearchQuery = searchQuery.trim().length > 0;
  const activeSearchQuery = hasSearchQuery ? searchQuery.trim() : "";
  const normalizedJumpDate = jumpDate?.trim() ?? "";

  if (normalizedJumpDate.length > 0) {
    const parsedJumpDate = parseDateParam(normalizedJumpDate);
    if (parsedJumpDate) {
      const jumpDateParam = formatRouteDateUtc(parsedJumpDate);
      if (jumpDateParam !== dateParam) {
        redirect(
          buildJournalDateHref(jumpDateParam, {
            searchQuery: activeSearchQuery
          })
        );
      }
    }
  }

  const searchResults = hasSearchQuery
    ? searchJournalEntries(searchQuery, {
        ownerUserId: DEFAULT_OWNER_USER_ID,
        limit: 25
      })
    : [];
  const searchHighlightTerms = hasSearchQuery ? buildHighlightTerms(activeSearchQuery) : [];
  const shouldHighlightEntry =
    hasSearchQuery &&
    searchHighlightTerms.length > 0 &&
    searchResults.some((result) => result.dateParam === dateParam);
  const entry = getJournalEntryForDate(dateParam);
  const previousDayEntry = shouldCopyPrevious ? getJournalEntryForDate(previousDateParam) : null;
  const initialEditorContent =
    previousDayEntry && previousDayEntry.bodyContent ? previousDayEntry.bodyContent : entry.bodyContent;

  async function saveEntryAction(formData: FormData) {
    "use server";
    await requireServerSession();

    const submittedContent = String(formData.get("entry_content") ?? "");
    upsertJournalEntryForDate(dateParam, submittedContent.trim());
    redirect(`/journal/${dateParam}`);
  }

  async function uploadImageAction(formData: FormData) {
    "use server";
    await requireServerSession();

    const editMode = String(formData.get("return_edit_mode") ?? "") === "1";
    const copyPrevious = String(formData.get("return_copy_previous") ?? "") === "1";
    const uploadedFileValue = formData.get("image_file");
    if (!(uploadedFileValue instanceof File)) {
      redirect(
        buildUploadRedirectPath(dateParam, {
          editMode,
          copyPrevious,
          uploadError: "missing_file"
        })
      );
    }

    const validationError = validateJournalImageUpload(uploadedFileValue);

    if (validationError) {
      redirect(
        buildUploadRedirectPath(dateParam, {
          editMode,
          copyPrevious,
          uploadError: validationError
        })
      );
    }

    try {
      const imagePath = await persistJournalImageUpload(uploadedFileValue, dateParam);
      insertImage(DEFAULT_OWNER_USER_ID, dateParam, imagePath);
    } catch {
      redirect(
        buildUploadRedirectPath(dateParam, {
          editMode,
          copyPrevious,
          uploadError: "file_write_failed"
        })
      );
    }

    redirect(
      buildUploadRedirectPath(dateParam, {
        editMode,
        copyPrevious,
        uploadSuccess: true
      })
    );
  }

  async function deleteImageAction(formData: FormData) {
    "use server";
    await requireServerSession();

    const editMode = String(formData.get("return_edit_mode") ?? "") === "1";
    const copyPrevious = String(formData.get("return_copy_previous") ?? "") === "1";
    const imageId = parsePositiveInteger(formData.get("image_id"));

    if (!imageId) {
      redirect(
        buildUploadRedirectPath(dateParam, {
          editMode,
          copyPrevious
        })
      );
    }

    const image = getImageByIdForOwner(imageId, DEFAULT_OWNER_USER_ID);

    if (!image || image.entryDate !== dateParam) {
      redirect(
        buildUploadRedirectPath(dateParam, {
          editMode,
          copyPrevious
        })
      );
    }

    const imageDeleted = deleteImageForOwner(imageId, DEFAULT_OWNER_USER_ID);

    if (imageDeleted) {
      const safeAbsolutePath = resolveJournalImageAbsolutePathIfSafe(image.imagePath);
      if (safeAbsolutePath) {
        try {
          await unlink(safeAbsolutePath);
        } catch (error) {
          const errorCode =
            typeof error === "object" && error !== null && "code" in error
              ? (error as { code?: string }).code
              : undefined;
          const isMissingFileError = errorCode === "ENOENT";

          if (!isMissingFileError) {
            // Ignore unexpected unlink errors to avoid blocking the journal workflow.
          }
        }
      }
    }

    redirect(
      buildUploadRedirectPath(dateParam, {
        editMode,
        copyPrevious
      })
    );
  }

  return (
    <main className="journal-page">
      <section className="journal-shell">
        <h1 className="journal-title">Journal</h1>

        <div className="journal-top-row">
          <div className="button-row">
            <Link href={buildJournalDateHref(previousDateParam, { searchQuery: activeSearchQuery })} className="journal-button">
              ← Previous Day
            </Link>
            <Link href={buildJournalDateHref(todayParam, { searchQuery: activeSearchQuery })} className="journal-button">
              Today
            </Link>
            <Link href={buildJournalDateHref(nextDateParam, { searchQuery: activeSearchQuery })} className="journal-button">
              Next Day →
            </Link>
            <JumpToDateForm
              initialDate={dateParam}
              formAction={buildJournalDateHref(dateParam, { searchQuery: activeSearchQuery })}
              activeSearchQuery={activeSearchQuery}
            />
          </div>
          <form method="post" action="/logout">
            <button type="submit" className="journal-button">
              Logout
            </button>
          </form>
        </div>

        <form method="get" action={`/journal/${dateParam}`} className="search-row">
          <input
            key={`search-input-${activeSearchQuery}`}
            type="search"
            name="search"
            className="journal-search"
            placeholder="Search journal entries"
            aria-label="Search journal entries"
            defaultValue={searchQuery}
          />
          {isEditMode ? <input type="hidden" name="edit" value="1" /> : null}
          {isEditMode && shouldCopyPrevious ? <input type="hidden" name="copyPrevious" value="1" /> : null}
          <button type="submit" className="journal-button">
            Search
          </button>
          {hasSearchQuery ? (
            <Link
              href={buildJournalDateHref(dateParam, { editMode: isEditMode, copyPrevious: shouldCopyPrevious })}
              className="journal-button"
            >
              Clear Search
            </Link>
          ) : null}
        </form>
        {hasSearchQuery ? (
          <section className="search-results" aria-label="Search results">
            <p className="search-results-summary">
              {searchResults.length > 0
                ? `Results for “${activeSearchQuery}”`
                : `No matches for “${activeSearchQuery}”.`}
            </p>
            {searchResults.length > 0 ? (
              <ul className="search-results-list">
                {searchResults.map((result) => {
                  const resultDate = parseDateParam(result.dateParam);
                  const resultDateLabel = resultDate ? formatDisplayDateUtc(resultDate) : result.dateParam;

                  return (
                    <li key={result.entryDate} className="search-result-item">
                      <Link
                        href={buildJournalDateHref(result.dateParam, { searchQuery: activeSearchQuery })}
                        className="search-result-link"
                      >
                        <span className="search-result-date">{resultDateLabel}</span>
                        <span className="search-result-snippet">
                          {result.snippet.length > 0 ? result.snippet : "No preview available."}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        ) : null}

        <section className="journal-day-card" aria-label="Selected journal day">
          <h2 className="journal-date-heading">{displayDate}</h2>

          <div className="journal-images">
            {entry.images.map((image) => (
              <div key={image.id} className="journal-image-item">
                <a href={image.src} target="_blank" rel="noopener noreferrer" className="journal-image-link">
                  <img src={image.src} alt={image.alt} className="journal-image-thumbnail" />
                </a>
                <form action={deleteImageAction} className="journal-image-delete-form">
                  <input type="hidden" name="image_id" value={String(image.id)} />
                  <input type="hidden" name="return_edit_mode" value={isEditMode ? "1" : "0"} />
                  <input type="hidden" name="return_copy_previous" value={shouldCopyPrevious ? "1" : "0"} />
                  <ImageDeleteButton
                    className="journal-image-delete-button"
                    ariaLabel={`Delete ${image.alt}`}
                    confirmMessage="Delete this image?"
                  />
                </form>
              </div>
            ))}
          </div>

          <div className="add-picture-row">
            <form action={uploadImageAction} className="add-picture-form">
              <label htmlFor="image-file" className="visually-hidden">
                Upload image
              </label>
              <input
                id="image-file"
                name="image_file"
                type="file"
                accept={ACCEPTED_IMAGE_MIME_TYPES}
                className="journal-file-input"
                required
              />
              <input type="hidden" name="return_edit_mode" value={isEditMode ? "1" : "0"} />
              <input type="hidden" name="return_copy_previous" value={shouldCopyPrevious ? "1" : "0"} />
              <button type="submit" className="journal-button">
                Add Picture
              </button>
            </form>
          </div>
          {uploadSuccessful ? <p className="upload-feedback upload-feedback--success">Picture uploaded.</p> : null}
          {uploadError ? <p className="upload-feedback upload-feedback--error">{formatUploadErrorMessage(uploadError)}</p> : null}

          <article className="entry-card">
            {isEditMode ? (
              <form action={saveEntryAction} className="entry-edit-form">
                <label htmlFor="entry-content" className="visually-hidden">
                  Edit journal entry
                </label>
                <textarea
                  id="entry-content"
                  name="entry_content"
                  defaultValue={initialEditorContent}
                  className="entry-editor"
                  rows={12}
                />
                <div className="button-row">
                  <button type="submit" className="journal-button">
                    Save Entry
                  </button>
                  <Link href={`/journal/${dateParam}`} className="journal-button">
                    Cancel
                  </Link>
                </div>
              </form>
            ) : entry.bodyContent ? (
              <div className="entry-body entry-markdown">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkBreaks]}
                  components={
                    shouldHighlightEntry
                      ? {
                          p: ({ children }) => <p>{highlightNode(children, searchHighlightTerms)}</p>,
                          li: ({ children }) => <li>{highlightNode(children, searchHighlightTerms)}</li>,
                          h1: ({ children }) => <h1>{highlightNode(children, searchHighlightTerms)}</h1>,
                          h2: ({ children }) => <h2>{highlightNode(children, searchHighlightTerms)}</h2>,
                          h3: ({ children }) => <h3>{highlightNode(children, searchHighlightTerms)}</h3>,
                          h4: ({ children }) => <h4>{highlightNode(children, searchHighlightTerms)}</h4>,
                          h5: ({ children }) => <h5>{highlightNode(children, searchHighlightTerms)}</h5>,
                          h6: ({ children }) => <h6>{highlightNode(children, searchHighlightTerms)}</h6>,
                          blockquote: ({ children }) => (
                            <blockquote>{highlightNode(children, searchHighlightTerms)}</blockquote>
                          ),
                          td: ({ children }) => <td>{highlightNode(children, searchHighlightTerms)}</td>,
                          th: ({ children }) => <th>{highlightNode(children, searchHighlightTerms)}</th>
                        }
                      : undefined
                  }
                >
                  {entry.bodyContent}
                </ReactMarkdown>
              </div>
            ) : (
              <p className="entry-empty">No entry yet for this date.</p>
            )}
          </article>

          {!isEditMode ? (
            <div className="entry-footer button-row">
              <Link href={`/journal/${dateParam}?edit=1`} className="journal-button">
                Edit Entry
              </Link>
              {isTodaySelected ? (
                <Link href={`/journal/${dateParam}?edit=1&copyPrevious=1`} className="journal-button">
                  Copy Previous Day
                </Link>
              ) : null}
            </div>
          ) : null}
        </section>
      </section>
    </main>
  );
}
