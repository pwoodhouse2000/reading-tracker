/** Deciding whether two titles and authors mean the same book. */

function words(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** "The Pirates' Code" and "Pirates' Code" are the same book. */
function mainTitle(value: string): string {
  return words(value).replace(/^(the|a|an) (?=.)/, '');
}

export function splitTitle(title: string, subtitle = ''): { main: string; subtitle: string } {
  const cleaned = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
  const colon = cleaned.indexOf(':');
  if (colon === -1) return { main: mainTitle(cleaned), subtitle: words(subtitle) };
  return { main: mainTitle(cleaned.slice(0, colon)), subtitle: words(cleaned.slice(colon + 1)) };
}

export function isUnknownAuthor(author?: string | null): boolean {
  return !author || ['', 'unknown', 'unknown author'].includes(words(author));
}

export function sameAuthor(a: string, b: string): boolean {
  const left = words(a);
  const right = words(b);
  if (left.replace(/ /g, '') === right.replace(/ /g, '')) return true;
  const l = left.split(' ');
  const r = right.split(' ');
  // "J. Ronson" and "Jon Ronson": same surname, compatible first name.
  const [first, other] = [l[0], r[0]];
  const compatibleFirst =
    first === other ||
    ((first.length === 1 || other.length === 1) && first[0] === other[0]);
  return l.length > 1 && r.length > 1 && l[l.length - 1] === r[r.length - 1] && compatibleFirst;
}

export function authorsMatch(requested: string, candidate: string): boolean {
  // Providers return one author; callers may send "A, B and C".
  return authorNames(requested).some((name) => sameAuthor(name, candidate));
}

function authorNames(authors: string): string[] {
  return authors
    .split(/,|;|&|\band\b/i)
    .map((name) => name.trim())
    .filter(Boolean);
}

/** Subtitles agree when either is absent or one contains the other. */
export function subtitlesAgree(a: string, b: string): boolean {
  return !a || !b || a.startsWith(b) || b.startsWith(a);
}

export interface ComparableBook {
  title: string;
  author: string;
  isbn?: string | null;
}

/** A book prepared for comparison, so a whole library can be checked quickly. */
export function comparable(book: ComparableBook) {
  return {
    ...splitTitle(book.title),
    numbers: (words(book.title).match(/\d+/g) || []).join(' '),
    author: book.author,
    names: authorNames(book.author),
    unknownAuthor: isUnknownAuthor(book.author),
    latinAuthor: /\p{Script=Latin}/u.test(book.author),
    isbn: (book.isbn || '').replace(/[^\dX]/gi, '').toUpperCase(),
  };
}

/** Why two books look like the same one, or null if they don't. */
export function duplicateReason(
  a: ReturnType<typeof comparable>,
  b: ReturnType<typeof comparable>
): string | null {
  const sameWriter =
    a.names.some((name) => b.names.some((other) => sameAuthor(name, other))) ||
    sameAuthor(a.author, b.author);
  // An ISBN alone isn't enough: lookups have attached one to the wrong book.
  if (a.isbn && a.isbn === b.isbn && sameWriter) return 'Same ISBN and author';
  if (!a.main || a.main !== b.main) return null;
  // Volumes of a series: "Death Note (Vol. 1)" and "Death Note (Vol. 2)".
  if (a.numbers && b.numbers && a.numbers !== b.numbers) return null;
  if (a.unknownAuthor || b.unknownAuthor || a.latinAuthor !== b.latinAuthor) {
    // With no author to compare ("Unknown", or "刘慈欣" and "Cixin Liu"), the
    // whole title has to be the same.
    return a.subtitle === b.subtitle ? 'Same title, but the authors could not be compared' : null;
  }
  return sameWriter && subtitlesAgree(a.subtitle, b.subtitle) ? 'Same title and author' : null;
}

export function findDuplicate<T extends ComparableBook>(book: ComparableBook, library: T[]): T | undefined {
  const wanted = comparable(book);
  return library.find((other) => duplicateReason(wanted, comparable(other)));
}
