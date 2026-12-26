import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BookForm } from '@/components/books/book-form';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: jest.fn() }),
}));

const novel = { title: 'Red Rising', author: 'Pierce Brown', category: 'FICTION' };

async function pickNovel() {
  fireEvent.change(screen.getByPlaceholderText(/Search by title/), {
    target: { value: 'Red Rising' },
  });
  fireEvent.click(await screen.findByRole('button', { name: /Red Rising/ }));
}
const category = () => document.querySelector<HTMLSelectElement>('select[name="category"]')!;

beforeEach(() => {
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ results: [novel] }) });
});

test('picking a search result sets the category', async () => {
  render(<BookForm mode="create" />);
  expect(category().value).toBe('NON_FICTION');
  await pickNovel();
  expect(category().value).toBe('FICTION');
});

test('a category chosen by hand is kept', async () => {
  render(<BookForm mode="create" />);
  fireEvent.change(category(), { target: { value: 'FICTION' } });
  fireEvent.change(category(), { target: { value: 'NON_FICTION' } });
  await pickNovel();
  expect(category().value).toBe('NON_FICTION');
});

test('a book already in the library is only added again on request', async () => {
  const fetchMock = global.fetch as jest.Mock;
  const duplicate = { id: 'old', title: 'Red Rising', author: 'Pierce Brown', status: 'TO_READ' };
  const saves: Array<{ allowDuplicate?: boolean }> = [];
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url !== '/api/books') return { ok: true, json: async () => ({ results: [] }) };
    const body = JSON.parse(String(init!.body));
    saves.push(body);
    return body.allowDuplicate
      ? { ok: true, status: 201, json: async () => ({}) }
      : { ok: false, status: 409, json: async () => ({ duplicate }) };
  });
  const { container } = render(<BookForm mode="create" prefill={{ title: 'Red Rising', author: 'Pierce Brown' }} />);
  const submit = () => fireEvent.submit(container.querySelector('form')!);

  submit();
  expect(await screen.findByRole('alert')).toHaveTextContent('You already have Red Rising by Pierce Brown (To Read)');
  expect(screen.getByRole('link', { name: 'See that book' })).toHaveAttribute('href', '/books/old');
  expect(mockPush).not.toHaveBeenCalled();

  fireEvent.change(container.querySelector('input[name="title"]')!, { target: { value: 'Red Rising II' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  submit();
  fireEvent.click(await screen.findByRole('button', { name: 'Add anyway' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/books'));
  expect(saves.map((body) => body.allowDuplicate)).toEqual([undefined, undefined, true]);
});
