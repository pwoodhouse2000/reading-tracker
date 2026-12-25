import { SUB_CATEGORIES } from '@/lib/constants';

export type BookCategory = 'FICTION' | 'NON_FICTION';

const plain = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim();

const genres = (category: BookCategory) =>
  new Set<string>(
    SUB_CATEGORIES[category].map((genre) => plain(genre.value)).filter((name) => name !== 'other')
  );
const FICTION_GENRES = genres('FICTION');
const NON_FICTION_GENRES = genres('NON_FICTION');

/**
 * Read a category from genres or labels someone chose: a sub-category such as
 * "👽 Science Fiction, Politics", or Todoist labels such as "non-fiction".
 */
export function categoryFromGenre(value?: string | null): BookCategory | undefined {
  const names = (value ?? '').split(',').map(plain).filter(Boolean);
  // Check this first: "non-fiction" also contains "fiction".
  if (names.some((name) => /\bnon ?fiction\b/.test(name))) return 'NON_FICTION';
  if (names.some((name) => /\bfiction$/.test(name) || FICTION_GENRES.has(name))) return 'FICTION';
  if (names.some((name) => NON_FICTION_GENRES.has(name))) return 'NON_FICTION';
  return undefined;
}

// "Fiction, history and criticism" describes a book about fiction.
const ABOUT_FICTION = /criticism|authorship|technique|study and teaching|appreciation/;
const NON_FICTION_SUBJECT =
  /\bnon ?fiction\b|^(biography autobiography|business economics|self help|health fitness|true crime)\b/;
// Often given to novels too (Animal Farm), so these only count on their own.
const WEAK_NON_FICTION_SUBJECT = /^(political|social) science\b/;
const FICTION_SUBJECT =
  /^((juvenile|young adult|childrens|children s) )?fiction\b|^(science|historical|fantasy|detective and mystery|political|psychological) fiction$|^graphic novels$|^comics graphic novels\b|^nyt .*\bfiction\b|^(drama|plays)$/;

/**
 * Judge a category from a book provider's subject headings. Headings are
 * crowd-sourced and messy, so mixed evidence gives no answer.
 */
export function categoryFromSubjects(subjects?: string[]): BookCategory | undefined {
  const names = (subjects ?? []).map(plain);
  const nonFiction = names.some((name) => NON_FICTION_SUBJECT.test(name));
  const fiction = names.some((name) => FICTION_SUBJECT.test(name) && !ABOUT_FICTION.test(name));
  if (fiction && nonFiction) return undefined;
  if (fiction) return 'FICTION';
  return nonFiction || names.some((name) => WEAK_NON_FICTION_SUBJECT.test(name))
    ? 'NON_FICTION'
    : undefined;
}
