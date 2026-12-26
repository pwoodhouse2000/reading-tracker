import { fireEvent, render, screen } from '@testing-library/react';
import { BookForm } from '@/components/books/book-form';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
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
