import { safeReturnPath } from '@/lib/return-path';

it.each(['/', '/books/new', '/books/abc/edit', '/settings/library?tab=bulk#top', '/discover'])(
  'keeps %s',
  (path) => expect(safeReturnPath(path)).toBe(path)
);

it.each([
  null,
  undefined,
  '',
  'https://example.com/login',
  '//example.com/login',
  '///example.com',
  '/\\example.com',
  '\\\\example.com',
  '/\t/example.com',
  '\n//example.com',
  '/.//example.com',
  '/books/..//example.com',
  '/%2e//example.com',
  'javascript:alert(1)',
  'http://return-path.invalid/books',
  'example.com',
])('sends %j to the home page', (value) => expect(safeReturnPath(value)).toBe('/'));

it('leaves another site named in the query alone', () => {
  expect(safeReturnPath('/books?q=//example.com')).toBe('/books?q=//example.com');
});
