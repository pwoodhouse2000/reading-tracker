import { findDuplicate } from '@/lib/book-match';

type Book = [string, string, string?];
const match = ([title, author, isbn]: Book, [ownedTitle, ownedAuthor, ownedIsbn]: Book) =>
  !!findDuplicate({ title, author, isbn }, [{ title: ownedTitle, author: ownedAuthor, isbn: ownedIsbn }]);

it.each<[string, Book, Book]>([
  ['the same book', ['Dune', 'Frank Herbert'], ['Dune', 'Frank Herbert']],
  ['case and punctuation', ['neuromancer', 'william gibson'], ['Neuromancer!', 'William Gibson']],
  ['a missing subtitle', ['Hidden Potential: The Science of Achieving Greater Things', 'Adam Grant'], ['Hidden Potential', 'Adam Grant']],
  ['a series note', ['Fourth Wing (The Empyrean, 1)', 'Rebecca Yarros'], ['Fourth Wing', 'Rebecca Yarros']],
  ['a leading "The"', ['The Hobbit', 'J.R.R. Tolkien'], ['Hobbit', 'J. R. R. Tolkien']],
  ['one of several authors', ['Good Omens', 'Neil Gaiman'], ['Good Omens', 'Terry Pratchett & Neil Gaiman']],
  ['an unknown author', ['The Psychology of Money', 'Morgan Housel'], ['The Psychology of Money', 'Unknown']],
  ['an author in another script', ["Death's End", 'Cixin Liu'], ["Death's End (The Three-Body Problem Series Book 3)", '刘慈欣']],
  ['another title with the same ISBN', ['Northern Lights', 'Philip Pullman', '978-0-440-23813-3'], ['The Golden Compass', 'Philip Pullman', '9780440238133']],
])('finds %s', (_name, book, owned) => {
  expect(match(book, owned)).toBe(true);
  expect(match(owned, book)).toBe(true);
});

it.each<[string, Book, Book]>([
  ['the same title by someone else', ['Transcription', 'Ben Lerner'], ['Transcription', 'Kate Atkinson']],
  ['another book by the author', ['Golden Son', 'Pierce Brown'], ['Red Rising', 'Pierce Brown']],
  ['another volume', ['Death Note (Vol. 2)', 'Tsugumi Ohba'], ['Death Note (Vol. 1)', 'Tsugumi Ohba']],
  ['another book in a named series', ['Star Wars: Thrawn', 'Timothy Zahn'], ['Star Wars: Heir to the Empire', 'Timothy Zahn']],
  ['a wrong ISBN on another book', ['Man and Superman', 'George Bernard Shaw', '9780374604721'], ['Comedy Book', 'Jesse David Fox', '9780374604721']],
  ['different subtitles with no author', ['Issue: One', 'Unknown'], ['Issue: Two', 'Unknown']],
])('allows %s', (_name, book, owned) => {
  expect(match(book, owned)).toBe(false);
  expect(match(owned, book)).toBe(false);
});
