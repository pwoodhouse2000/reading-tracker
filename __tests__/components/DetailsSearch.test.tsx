import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { changesFor, DetailsSearch } from '@/components/books/details-search';
import { useAuth } from '@/components/auth/auth-provider';

const refresh = jest.fn();
jest.mock('@/components/auth/auth-provider', () => ({ useAuth: jest.fn() }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const mockFetch = jest.fn();
global.fetch = mockFetch;

const book = {
  id: 'b1', title: 'The Castle: Adventures in a World', author: 'Jon Ronson & Someone Else',
  mediaTypes: 'PAPER', coverImageUrl: null, summary: null, isbn: null,
  totalPages: null, currentPage: null, apiSource: null,
};
const right = {
  title: 'The Castle', author: 'Jon Ronson', summary: 'Right synopsis', isbn: '9780000000001',
  coverImageUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg', pageCount: 320, apiSource: 'combined',
};
const other = { title: 'The Castle', author: 'Franz Kafka', summary: 'Other synopsis', apiSource: 'google_books' };

const reply = (body: unknown, ok = true) => ({ ok, json: async () => body });
const patches = () =>
  mockFetch.mock.calls.filter(([, init]) => init?.method === 'PATCH').map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ isAuthenticated: true, isLoading: false });
  mockFetch.mockImplementation(async (_url: string, init?: RequestInit) =>
    init?.method === 'PATCH' ? reply({}) : reply({ results: [other, right] })
  );
});

it('is hidden from signed-out visitors', () => {
  (useAuth as jest.Mock).mockReturnValue({ isAuthenticated: false, isLoading: false });
  const { container } = render(<DetailsSearch book={book} />);
  expect(container).toBeEmptyDOMElement();
});

it('searches straight away and saves the book you pick', async () => {
  render(<DetailsSearch book={book} />);
  fireEvent.click(screen.getByRole('button', { name: 'Find details' }));
  expect(mockFetch).toHaveBeenCalledWith('/api/books/search?q=The+Castle+Jon+Ronson');

  fireEvent.click(await screen.findByRole('button', { name: 'Use The Castle by Jon Ronson' }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(patches()).toEqual([{
    coverImageUrl: right.coverImageUrl, summary: 'Right synopsis', apiSource: 'combined',
    isbn: '9780000000001', totalPages: 320,
  }]);
});

it('offers another search on a complete book, and undo restores the old details', async () => {
  const wrong = { ...book, coverImageUrl: 'https://books.google.com/wrong', summary: 'Wrong', isbn: '1', totalPages: 99, apiSource: 'google_books' };
  render(<DetailsSearch book={wrong} />);
  fireEvent.click(screen.getByRole('button', { name: 'Wrong book? Search again' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use The Castle by Jon Ronson' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
  await screen.findByText('Previous details restored.');
  expect(patches()[1]).toEqual({
    coverImageUrl: 'https://books.google.com/wrong', summary: 'Wrong', apiSource: 'google_books', isbn: '1', totalPages: 99,
  });
});

it('searches by ISBN when given one', async () => {
  render(<DetailsSearch book={book} />);
  fireEvent.click(screen.getByRole('button', { name: 'Find details' }));
  await screen.findByRole('list', { name: 'Search results' });
  fireEvent.change(screen.getByLabelText('Title, author or ISBN'), { target: { value: '978-0-00-000000-1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith('/api/books/search?isbn=9780000000001'));
  await screen.findByRole('button', { name: 'Search' });
});

it('can remove wrong details without choosing a replacement', async () => {
  render(<DetailsSearch book={{ ...book, summary: 'Wrong' }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Find details' }));
  fireEvent.click(await screen.findByRole('button', { name: /None of these/ }));
  await screen.findByText('Cover and synopsis removed.');
  expect(patches()).toEqual([{ coverImageUrl: null, summary: null, apiSource: null }]);
});

it('keeps the results open and explains when saving fails', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockFetch.mockImplementation(async (_url: string, init?: RequestInit) =>
    init?.method === 'PATCH' ? reply({ error: 'Unauthorized' }, false) : reply({ results: [right] })
  );
  render(<DetailsSearch book={book} />);
  fireEvent.click(screen.getByRole('button', { name: 'Find details' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use The Castle by Jon Ronson' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unauthorized');
  expect(screen.getByRole('list', { name: 'Search results' })).toBeInTheDocument();
  expect(refresh).not.toHaveBeenCalled();
});

describe('changesFor', () => {
  it('leaves an audiobook\'s ISBN and page count alone', () => {
    const changes = changesFor({ ...book, mediaTypes: 'AUDIOBOOK' }, right);
    expect(changes).not.toHaveProperty('isbn');
    expect(changes).not.toHaveProperty('totalPages');
  });
  it('clears a wrong cover when the right book has none', () => {
    expect(changesFor({ ...book, coverImageUrl: 'https://wrong' }, other).coverImageUrl).toBeNull();
  });
  it('fills in an unknown author but never overwrites a known one', () => {
    expect(changesFor({ ...book, author: 'Unknown' }, right).author).toBe('Jon Ronson');
    expect(changesFor(book, other)).not.toHaveProperty('author');
  });
  it('ignores a page count below current progress', () => {
    expect(changesFor({ ...book, currentPage: 400 }, right)).not.toHaveProperty('totalPages');
  });
});
