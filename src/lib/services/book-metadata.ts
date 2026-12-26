import { BookInfo, getBookByISBN, searchOpenLibrary } from './open-library';
import { searchGoogleBooks, searchGoogleBooksByISBN } from './google-books';
import { plainText } from '@/lib/plain-text';
import { BookCategory } from '@/lib/genre';
import { authorsMatch, isUnknownAuthor, sameAuthor, splitTitle, subtitlesAgree } from '@/lib/book-match';

/**
 * Unattended metadata lookup, used when nobody is there to pick the right
 * result: books created through the API (e.g. by Bookworm) and bulk enrichment.
 *
 * Unlike the search box it only accepts a confident title + author (or ISBN)
 * match. A missing cover is easier to spot and fix than a wrong one.
 */
export interface MetadataRequest {
  title: string;
  author?: string | null;
  isbn?: string | null;
  mediaTypes?: string | null;
}

export interface BookMetadata {
  summary?: string;
  coverImageUrl?: string;
  totalPages?: number;
  /** Fiction or non-fiction, when the providers make it clear. */
  category?: BookCategory;
  apiSource?: string;
}

const LOOKUP_TIMEOUT_MS = 8000;

/** Keep only results that are confidently the requested book. */
export function matchingBooks(request: MetadataRequest, candidates: BookInfo[]): BookInfo[] {
  const wanted = splitTitle(request.title);
  if (!wanted.main) return [];

  const unknownAuthor = isUnknownAuthor(request.author);
  const matches = candidates.filter((book) => {
    if (!book.title) return false;
    const found = splitTitle(book.title, book.subtitle);
    return (
      found.main === wanted.main &&
      subtitlesAgree(wanted.subtitle, found.subtitle) &&
      (unknownAuthor
        ? !isUnknownAuthor(book.author)
        : authorsMatch(request.author as string, book.author))
    );
  });

  // Without an author to check, every match has to agree on who wrote it.
  if (unknownAuthor && matches.some((book) => !sameAuthor(book.author, matches[0].author))) {
    return [];
  }

  // "Star Wars" by one author could be several books. If no result has the
  // bare title and the subtitles disagree, we can't tell which is wanted.
  if (!wanted.subtitle) {
    const exact = matches.filter((book) => !splitTitle(book.title, book.subtitle).subtitle);
    if (exact.length > 0) return exact;
    const subtitles = matches.map((book) => splitTitle(book.title, book.subtitle).subtitle);
    if (subtitles.some((a) => subtitles.some((b) => !subtitlesAgree(a, b)))) return [];
  }

  return matches;
}

function findCategory(matches: BookInfo[]): BookCategory | undefined {
  // Google's are the publisher's own; Open Library's are crowd-sourced.
  const google = matches.filter((book) => book.apiSource === 'google_books');
  return [...google, ...matches].find((book) => book.category)?.category;
}

function combine(
  matches: BookInfo[],
  category: BookCategory | undefined,
  mediaTypes?: string | null
): BookMetadata | null {
  const from = (source: string) => matches.filter((book) => book.apiSource === source);
  // Open Library covers are cleaner; Google descriptions are better.
  const cover = [...from('open_library'), ...matches].find((book) => book.coverImageUrl);
  const summary = [...from('google_books'), ...matches].find((book) => book.summary);
  if (!cover && !summary && !category) return null;

  const sources = new Set([cover?.apiSource, summary?.apiSource].filter(Boolean));
  // Print page counts are meaningless for an audiobook.
  const audioOnly = mediaTypes === 'AUDIOBOOK';
  return {
    coverImageUrl: cover?.coverImageUrl,
    summary: summary?.summary && plainText(summary.summary),
    totalPages: audioOnly ? undefined : matches.find((book) => book.pageCount)?.pageCount,
    category,
    apiSource: sources.size > 1 ? 'combined' : [...sources][0],
  };
}

async function lookup(request: MetadataRequest): Promise<BookMetadata | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  const matches: BookInfo[] = [];

  const isbn = request.isbn?.replace(/[-\s]/g, '');
  if (isbn) {
    const editions = await Promise.all([
      getBookByISBN(isbn),
      searchGoogleBooksByISBN(isbn, apiKey),
    ]);
    // Providers sometimes hold the wrong record for an ISBN; check the title.
    const wanted = splitTitle(request.title).main;
    for (const book of editions) {
      if (book && splitTitle(book.title).main === wanted) matches.push(book);
    }
  }

  let category = findCategory(matches);
  const needsDetails =
    !matches.some((b) => b.coverImageUrl) || !matches.some((b) => b.summary);
  if (needsDetails || !category) {
    // Search on the main title: long subtitles often return nothing.
    const title = request.title.split(':')[0].trim();
    const author = isUnknownAuthor(request.author)
      ? ''
      : (request.author as string).split(/,|;|&|\band\b/i)[0].trim();
    const query = `${title} ${author}`.trim();
    const [openLibrary, google] = await Promise.all([
      searchOpenLibrary(query),
      searchGoogleBooks(query, apiKey),
    ]);
    const found = matchingBooks(request, [...openLibrary, ...google]);
    category ??= findCategory(found);
    // Exact-edition matches stay first so their fields win.
    if (needsDetails) matches.push(...found);
  }

  return combine(matches, category, request.mediaTypes);
}

/**
 * Look up a cover, synopsis and page count. Never throws and never takes
 * longer than the timeout, so callers can save the book regardless.
 */
export async function findBookMetadata(
  request: MetadataRequest,
  timeoutMs = LOOKUP_TIMEOUT_MS
): Promise<BookMetadata | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookup(request),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          console.warn(`Metadata lookup timed out for "${request.title}"`);
          resolve(null);
        }, timeoutMs);
      }),
    ]);
  } catch (error) {
    console.error(`Metadata lookup failed for "${request.title}":`, error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
