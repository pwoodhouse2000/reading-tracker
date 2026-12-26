import { findBookMetadata, matchingBooks } from '@/lib/services/book-metadata';
import { plainText } from '@/lib/plain-text';
import { getBookByISBN, searchOpenLibrary } from '@/lib/services/open-library';
import { searchGoogleBooks, searchGoogleBooksByISBN } from '@/lib/services/google-books';

jest.mock('@/lib/services/open-library', () => ({
  searchOpenLibrary: jest.fn(),
  getBookByISBN: jest.fn(),
}));
jest.mock('@/lib/services/google-books', () => ({
  searchGoogleBooks: jest.fn(),
  searchGoogleBooksByISBN: jest.fn(),
}));

const openLibrary = searchOpenLibrary as jest.Mock;
const google = searchGoogleBooks as jest.Mock;
const openLibraryISBN = getBookByISBN as jest.Mock;
const googleISBN = searchGoogleBooksByISBN as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  openLibrary.mockResolvedValue([]);
  google.mockResolvedValue([]);
  openLibraryISBN.mockResolvedValue(null);
  googleISBN.mockResolvedValue(null);
});

const titles = (request: object, candidates: object[]) =>
  matchingBooks(request as any, candidates as any).map((book) => book.title);

describe('matchingBooks', () => {
  it.each([
    ['subtitle missing from the result', 'The Castle: Adventures in a World', 'Jon Ronson', 'The Castle', 'Jon Ronson'],
    ['leading article', "Pirates' Code", 'Rebecca Simon', 'The Pirates’ Code', 'Rebecca Simon'],
    ['accents', 'The Nerd Reich', 'Gil Duran', 'The Nerd Reich', 'Gil Durán'],
    ['middle initial', 'A Brief History of Intelligence', 'Max Bennett', 'A Brief History of Intelligence', 'Max S. Bennett'],
    ['spaced initials', 'Seven Pillars of Wisdom', 'T.E. Lawrence', 'Seven Pillars of Wisdom', 'T. E. Lawrence'],
    ['co-authors', 'On Jokes', 'Jimmy Carr, Amanda Baker', 'On Jokes (or, why)', 'Jimmy Carr'],
  ])('accepts %s', (_name, title, author, foundTitle, foundAuthor) => {
    expect(titles({ title, author }, [{ title: foundTitle, author: foundAuthor }])).toEqual([foundTitle]);
  });

  it.each([
    ['same title, different author', 'Co-Existence', 'Ethan Mollick', { title: 'Co-Existence', author: 'Animesh Sen' }],
    ['same author, different book', 'The God Test', 'Robert Wright', { title: 'The Moral Animal', author: 'Robert Wright' }],
    ['same surname, different person', 'Dune', 'Frank Herbert', { title: 'Dune', author: 'Brian Herbert' }],
    ['a companion about the book', 'The God Test', 'Robert Wright', { title: 'Robert Wright And The God Test', author: 'Sarah Tech' }],
    ['a different book in a series', 'Star Wars: Heir to the Empire', 'Timothy Zahn', { title: 'Star Wars', subtitle: 'Dark Force Rising', author: 'Timothy Zahn' }],
  ])('rejects %s', (_name, title, author, found) => {
    expect(titles({ title, author }, [found])).toEqual([]);
  });

  it('refuses to guess when the title could be several books', () => {
    expect(titles({ title: 'Star Wars', author: 'Timothy Zahn' }, [
      { title: 'Star Wars: Heir to the Empire', author: 'Timothy Zahn' },
      { title: 'Star Wars: Dark Force Rising', author: 'Timothy Zahn' },
    ])).toEqual([]);
  });

  it('only matches an unknown author when every result agrees on one', () => {
    const request = { title: 'Flow', author: 'Unknown' };
    const flow = { title: 'Flow', author: 'Mihaly Csikszentmihalyi' };
    expect(titles(request, [flow])).toEqual(['Flow']);
    expect(titles(request, [flow, { title: 'Flow', author: 'Someone Else' }])).toEqual([]);
  });
});

describe('findBookMetadata', () => {
  const print = {
    title: 'The God Test', author: 'Robert Wright', isbn: '9781668061657', pageCount: 368,
    coverImageUrl: 'https://covers.openlibrary.org/print.jpg', apiSource: 'open_library',
  };
  const ukAudio = {
    title: 'The God Test', author: 'Robert Wright', isbn: '9781398568198',
    coverImageUrl: 'https://books.google.com/uk', summary: 'UK synopsis', apiSource: 'google_books',
  };
  const usAudio = {
    title: 'The God Test', author: 'Robert Wright', isbn: '9781668110423',
    coverImageUrl: 'https://books.google.com/us', summary: 'US synopsis', apiSource: 'google_books',
  };

  it('uses the exact edition when an ISBN is given', async () => {
    googleISBN.mockResolvedValue(usAudio);
    openLibrary.mockResolvedValue([print]);
    google.mockResolvedValue([ukAudio]);
    const found = await findBookMetadata({
      title: 'The God Test', author: 'Robert Wright', isbn: '978-1-66811-042-3', mediaTypes: 'AUDIOBOOK',
    });
    expect(googleISBN).toHaveBeenCalledWith('9781668110423', undefined);
    expect(found).toMatchObject({ coverImageUrl: usAudio.coverImageUrl, summary: 'US synopsis' });
  });

  it('never gives an audiobook a print page count or a guessed ISBN', async () => {
    openLibrary.mockResolvedValue([print]);
    google.mockResolvedValue([ukAudio]);
    const found = await findBookMetadata({
      title: 'The God Test: Artificial Intelligence and Our Coming Cosmic Reckoning',
      author: 'Robert Wright', mediaTypes: 'AUDIOBOOK',
    });
    expect(found).toMatchObject({ coverImageUrl: print.coverImageUrl, summary: 'UK synopsis', apiSource: 'combined' });
    expect(found?.totalPages).toBeUndefined();
    expect(found).not.toHaveProperty('isbn');
  });

  it('ignores an ISBN record for some other book', async () => {
    openLibraryISBN.mockResolvedValue({ title: 'Wrong Book', author: 'X', coverImageUrl: 'https://x', summary: 'x' });
    expect(await findBookMetadata({ title: 'Dune', author: 'Frank Herbert', isbn: '1' })).toBeNull();
  });

  it('returns null rather than throwing when a provider fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    google.mockRejectedValue(new Error('outage'));
    expect(await findBookMetadata({ title: 'Dune', author: 'Frank Herbert' })).toBeNull();
  });

  it('gives up after the timeout', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    google.mockReturnValue(new Promise(() => {}));
    expect(await findBookMetadata({ title: 'Dune', author: 'Frank Herbert' }, 10)).toBeNull();
  });
});

it('turns provider markup into plain text', () => {
  expect(plainText('<b>Bold</b> &amp; *italic*<br>Next **line**')).toBe('Bold & italic\nNext line');
  expect(plainText('E = m * c * 2')).toBe('E = m * c * 2');
});

describe('findBookMetadata category', () => {
  const request = { title: 'Hoot', author: 'Carl Hiaasen' };
  const hoot = { title: 'Hoot', author: 'Carl Hiaasen' };

  it('prefers the publisher category from Google', async () => {
    openLibrary.mockResolvedValue([{ ...hoot, category: 'NON_FICTION', apiSource: 'open_library' }]);
    google.mockResolvedValue([{ ...hoot, category: 'FICTION', apiSource: 'google_books' }]);
    expect(await findBookMetadata(request)).toMatchObject({ category: 'FICTION' });
  });

  it('ignores the category of a different book', async () => {
    openLibrary.mockResolvedValue([{ title: 'Hoot Owls', author: 'Someone Else', category: 'FICTION' }]);
    expect(await findBookMetadata(request)).toBeNull();
  });

  it('searches for the category without replacing an exact edition', async () => {
    openLibraryISBN.mockResolvedValue({
      ...hoot, coverImageUrl: 'exact.jpg', summary: 'exact', apiSource: 'open_library',
    });
    google.mockResolvedValue([{ ...hoot, category: 'FICTION', summary: 'other', apiSource: 'google_books' }]);
    expect(await findBookMetadata({ ...request, isbn: '123' })).toMatchObject({
      category: 'FICTION', coverImageUrl: 'exact.jpg', summary: 'exact',
    });
  });
});
