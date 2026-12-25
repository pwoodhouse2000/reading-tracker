import { categoryFromGenre, categoryFromSubjects } from '@/lib/genre';
import { cleanupSuggestions, ShelfBook } from '@/lib/library-tools';

describe('categoryFromGenre', () => {
  it.each([
    ['fiction', 'FICTION'],
    ['Historical Fiction', 'FICTION'],
    ['👽 Science Fiction, Politics', 'FICTION'],
    ['🧙‍♂️ Fantasy, 💀 Horror', 'FICTION'],
    ['non-fiction', 'NON_FICTION'],
    ['Nonfiction', 'NON_FICTION'],
    ['non_fiction,books', 'NON_FICTION'],
    ['🦕 History', 'NON_FICTION'],
    ['Young Adult', undefined],
    ['Other', undefined],
    ['', undefined],
    [null, undefined],
  ])('reads %s as %s', (value, expected) => {
    expect(categoryFromGenre(value)).toBe(expected);
  });
});

describe('categoryFromSubjects', () => {
  // Trimmed from real Open Library and Google Books records.
  it.each([
    ['a novel', ['Science Fiction', 'Fiction, science fiction, general'], 'FICTION'],
    ['a Google category', ['Juvenile Fiction'], 'FICTION'],
    ['a play', ['Drama', 'Plays', 'Twins'], 'FICTION'],
    ['a bestseller list', ['Death', 'nyt:hardcover-fiction=2018-10-14'], 'FICTION'],
    ['a political novel', ['Fiction', 'Political science', 'Fiction, satire'], 'FICTION'],
    ['non-fiction', ['History', 'Non-Fiction'], 'NON_FICTION'],
    ['a non-fiction bestseller list', ['nyt:e-book-nonfiction=2017-03-12'], 'NON_FICTION'],
    ['a Google non-fiction category', ['Business & Economics'], 'NON_FICTION'],
    ['a memoir in comics', ['Graphic novels', 'Biography & Autobiography'], undefined],
    ['a book about fiction', ['Fiction, history and criticism', 'English literature'], undefined],
    ['nothing useful', ['Memory', 'Love'], undefined],
    ['no subjects', undefined, undefined],
  ])('judges %s', (_name, subjects, expected) => {
    expect(categoryFromSubjects(subjects as string[] | undefined)).toBe(expected);
  });
});

test('cleanup reads imported genres and ignores "a novel approach"', () => {
  const book = (id: string, subCategory: string | null, summary: string) =>
    ({ id, title: id, author: id, category: 'NON_FICTION', subCategory, summary }) as ShelfBook;
  const { metadata } = cleanupSuggestions([
    book('ferryman', '👽 Science Fiction', ''),
    book('paradise', null, 'His romantic and witty first novel, written young.'),
    book('voyage', null, 'An adventure novel for reflection'),
    book('thinking', null, 'It offers a novel approach for readers.'),
    book('order', null, 'A rich, novel appreciation of time.'),
  ]);
  expect(metadata.map((s) => s.book.id)).toEqual(['ferryman', 'paradise', 'voyage']);
});
