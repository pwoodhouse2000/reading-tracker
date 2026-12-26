/**
 * Tests for /api/books/[id], /api/books/reorder, /api/books/search, /api/books/enrich
 * @jest-environment node
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    book: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      $transaction: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock('@/lib/auth-guard', () => ({
  requireAuth: jest.fn().mockResolvedValue(null),
}));

// Mock book-api for search and enrich routes
jest.mock('@/lib/services/book-api', () => ({
  searchBooks: jest.fn(),
  searchBookByISBN: jest.fn(),
}));

jest.mock('@/lib/services/book-metadata', () => ({
  findBookMetadata: jest.fn(),
}));

import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth-guard';
import { searchBooks, searchBookByISBN } from '@/lib/services/book-api';
import { findBookMetadata } from '@/lib/services/book-metadata';
import { NextRequest, NextResponse } from 'next/server';

import {
  GET as bookIdGET,
  PATCH as bookIdPATCH,
  DELETE as bookIdDELETE,
} from '@/app/api/books/[id]/route';
import { POST as booksPOST } from '@/app/api/books/route';
import { POST as reorderPOST } from '@/app/api/books/reorder/route';
import { GET as searchGET } from '@/app/api/books/search/route';
import { POST as enrichPOST } from '@/app/api/books/enrich/route';

const mockBook = prisma.book as unknown as {
  findUnique: jest.Mock;
  findMany: jest.Mock;
  create: jest.Mock;
  update: jest.Mock;
  delete: jest.Mock;
};
const mockPrisma = prisma as unknown as { $transaction: jest.Mock };
const mockRequireAuth = requireAuth as jest.Mock;
const mockSearchBooks = searchBooks as jest.Mock;
const mockSearchByISBN = searchBookByISBN as jest.Mock;
const mockFindMetadata = findBookMetadata as jest.Mock;

function makeReq(url: string, body?: unknown, method = 'GET'): NextRequest {
  return new NextRequest(url, {
    method,
    body: body != null ? JSON.stringify(body) : undefined,
    headers: body != null ? { 'content-type': 'application/json' } : {},
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBook.findUnique.mockResolvedValue({id:'book-1',dateStarted:null,dateFinished:null,totalPages:null});
  mockRequireAuth.mockResolvedValue(null);
  mockFindMetadata.mockResolvedValue(null);
  mockBook.findMany.mockResolvedValue([]);
});

// =============================================================================
describe('GET /api/books/[id]', () => {
  const ctx = { params: Promise.resolve({ id: 'book-1' }) };

  it('returns book with notes when found', async () => {
    mockBook.findUnique.mockResolvedValue({ id: 'book-1', title: 'Dune', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1');
    const res = await bookIdGET(req, ctx);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.id).toBe('book-1');
  });

  it('returns 404 when book not found', async () => {
    mockBook.findUnique.mockResolvedValue(null);
    const req = makeReq('http://localhost/api/books/missing');
    const res = await bookIdGET(req, { params: Promise.resolve({ id: 'missing' }) });
    expect(res.status).toBe(404);
  });

  it('returns 500 on prisma error', async () => {
    mockBook.findUnique.mockRejectedValueOnce(new Error('db'));
    const req = makeReq('http://localhost/api/books/book-1');
    const res = await bookIdGET(req, ctx);
    expect(res.status).toBe(500);
  });
});

// =============================================================================
describe('PATCH /api/books/[id]', () => {
  const ctx = { params: Promise.resolve({ id: 'book-1' }) };

  it('updates a book and returns it', async () => {
    const updated = { id: 'book-1', status: 'READING', notes: [] };
    mockBook.update.mockResolvedValue(updated);
    const req = makeReq('http://localhost/api/books/book-1', { status: 'READING' }, 'PATCH');
    const res = await bookIdPATCH(req, ctx);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe('READING');
  });

  it('auto-sets dateStarted when status changes to READING', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', status: 'READING', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { status: 'READING' }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.dateStarted).toBeInstanceOf(Date);
  });

  it('auto-sets dateFinished when status changes to FINISHED', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', status: 'FINISHED', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { status: 'FINISHED' }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.dateFinished).toBeInstanceOf(Date);
  });

  it('sets currentPage to totalPages when status changes to FINISHED and totalPages provided', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', status: 'FINISHED', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { status: 'FINISHED', totalPages: 320 }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.currentPage).toBe(320);
  });

  it('sets currentPage from existing totalPages when status changes to FINISHED', async () => {
    mockBook.findUnique.mockResolvedValue({ id: 'book-1', totalPages: 417 });
    mockBook.update.mockResolvedValue({ id: 'b1', status: 'FINISHED', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { status: 'FINISHED' }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.currentPage).toBe(417);
  });

  it('does not set currentPage on FINISHED when totalPages is unknown', async () => {
    mockBook.findUnique.mockResolvedValue({ id: 'book-1', totalPages: null });
    mockBook.update.mockResolvedValue({ id: 'b1', status: 'FINISHED', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { status: 'FINISHED' }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.currentPage).toBeUndefined();
  });

  it('clears currentPage when status changes back to TO_READ', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', status: 'TO_READ', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { status: 'TO_READ' }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.currentPage).toBeNull();
  });

  it('persists currentPage and totalPages updates', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', currentPage: 147, totalPages: 320, notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { currentPage: 147, totalPages: 320 }, 'PATCH');
    const res = await bookIdPATCH(req, ctx);
    expect(res.status).toBe(200);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.currentPage).toBe(147);
    expect(updateData.totalPages).toBe(320);
  });

  it('allows clearing currentPage with null', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', currentPage: null, notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { currentPage: null }, 'PATCH');
    const res = await bookIdPATCH(req, ctx);
    expect(res.status).toBe(200);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.currentPage).toBeNull();
  });

  it('converts dateStarted string to Date object', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { dateStarted: '2024-01-15' }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.dateStarted).toBeInstanceOf(Date);
  });

  it('converts empty string dateStarted to null', async () => {
    mockBook.update.mockResolvedValue({ id: 'b1', notes: [] });
    const req = makeReq('http://localhost/api/books/book-1', { dateStarted: '' }, 'PATCH');
    await bookIdPATCH(req, ctx);
    const updateData = mockBook.update.mock.calls[0][0].data;
    expect(updateData.dateStarted).toBeNull();
  });

  it('returns 401 when not authenticated', async () => {
    mockRequireAuth.mockResolvedValueOnce(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );
    const req = makeReq('http://localhost/api/books/book-1', { title: 'New' }, 'PATCH');
    const res = await bookIdPATCH(req, ctx);
    expect(res.status).toBe(401);
    expect(mockBook.update).not.toHaveBeenCalled();
  });

  it('returns 500 on prisma error', async () => {
    mockBook.update.mockRejectedValueOnce(new Error('db'));
    const req = makeReq('http://localhost/api/books/book-1', { title: 'x' }, 'PATCH');
    const res = await bookIdPATCH(req, ctx);
    expect(res.status).toBe(500);
  });
});

// =============================================================================
describe('POST /api/books', () => {
  it('creates a book with page progress fields', async () => {
    const created = { id: 'book-1', title: 'Dune', currentPage: 10, totalPages: 320 };
    mockBook.create.mockResolvedValue(created);
    const req = makeReq('http://localhost/api/books', {
      title: 'Dune',
      author: 'Frank Herbert',
      currentPage: 10,
      totalPages: 320,
    }, 'POST');
    const res = await booksPOST(req);
    expect(res.status).toBe(201);
    const createData = mockBook.create.mock.calls[0][0].data;
    expect(createData.currentPage).toBe(10);
    expect(createData.totalPages).toBe(320);
  });

  it('defaults page progress fields to undefined when not provided', async () => {
    mockBook.create.mockResolvedValue({ id: 'book-1', title: 'Dune' });
    const req = makeReq('http://localhost/api/books', {
      title: 'Dune',
      author: 'Frank Herbert',
    }, 'POST');
    const res = await booksPOST(req);
    expect(res.status).toBe(201);
    const createData = mockBook.create.mock.calls[0][0].data;
    expect(createData.currentPage).toBeUndefined();
    expect(createData.totalPages).toBeUndefined();
  });

  it('returns 401 when not authenticated', async () => {
    mockRequireAuth.mockResolvedValueOnce(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );
    const req = makeReq('http://localhost/api/books', { title: 'Dune', author: 'Frank Herbert' }, 'POST');
    const res = await booksPOST(req);
    expect(res.status).toBe(401);
  });

  it('returns 500 on prisma error', async () => {
    mockBook.create.mockRejectedValueOnce(new Error('db'));
    const req = makeReq('http://localhost/api/books', { title: 'Dune', author: 'Frank Herbert' }, 'POST');
    const res = await booksPOST(req);
    expect(res.status).toBe(500);
  });
});

// =============================================================================
describe('POST /api/books duplicates', () => {
  const owned = { id: 'dune-1', title: 'Dune', author: 'Frank Herbert', isbn: null, status: 'TO_READ' };
  const post = (body: object) =>
    booksPOST(makeReq('http://localhost/api/books', { title: 'Dune', author: 'Frank Herbert', ...body }, 'POST'));
  beforeEach(() => {
    mockBook.findMany.mockResolvedValue([owned]);
    mockBook.create.mockResolvedValue({ id: 'new' });
  });

  it('says which book is already there and adds nothing', async () => {
    const res = await post({ title: 'Dune: Deluxe Edition' });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.duplicate).toEqual({ id: 'dune-1', title: 'Dune', author: 'Frank Herbert', status: 'TO_READ' });
    expect(body.error).toContain('"Dune" by Frank Herbert is already in the library (To Read)');
    expect(body.error).toContain('PATCH /api/books/dune-1');
    expect(body.error).toContain('"allowDuplicate": true');
    expect(mockBook.create).not.toHaveBeenCalled();
    expect(mockFindMetadata).not.toHaveBeenCalled();
  });
  it('adds it when told to, without saving the flag', async () => {
    expect((await post({ allowDuplicate: true })).status).toBe(201);
    expect(mockBook.create.mock.calls[0][0].data).not.toHaveProperty('allowDuplicate');
  });
  it('only accepts true as permission', async () => {
    expect((await post({ allowDuplicate: 'no' })).status).toBe(409);
  });
  it('adds a different book', async () => {
    expect((await post({ title: 'Dune Messiah' })).status).toBe(201);
  });
  it.each([[[]], ['text'], [{}]])('still rejects %j', async (body) => {
    const res = await booksPOST(makeReq('http://localhost/api/books', body, 'POST'));
    expect(res.status).toBe(400);
  });
});

// =============================================================================
describe('POST /api/books category', () => {
  const post = async (body: object) => {
    mockBook.create.mockResolvedValue({});
    await booksPOST(makeReq('http://localhost/api/books', { title: 'T', author: 'A', ...body }, 'POST'));
    return mockBook.create.mock.calls[0][0].data.category;
  };
  beforeEach(() => {
    jest.clearAllMocks();
    mockFindMetadata.mockResolvedValue({ category: 'FICTION' });
  });

  it('uses the looked-up category when none is sent', async () => {
    expect(await post({})).toBe('FICTION');
  });
  it('still looks it up when the cover and synopsis are supplied', async () => {
    expect(await post({ coverImageUrl: 'https://x/y.jpg', summary: 's' })).toBe('FICTION');
  });
  it('keeps the category it is sent', async () => {
    expect(await post({ category: 'NON_FICTION' })).toBe('NON_FICTION');
  });
  it('takes the hint from a sub-category', async () => {
    expect(await post({ subCategory: 'History' })).toBe('NON_FICTION');
  });
  it('falls back to non-fiction when nothing is known', async () => {
    mockFindMetadata.mockResolvedValue(null);
    expect(await post({})).toBe('NON_FICTION');
  });
});

describe('DELETE /api/books/[id]', () => {
  const ctx = { params: Promise.resolve({ id: 'book-1' }) };

  it('deletes book and returns success', async () => {
    mockBook.delete.mockResolvedValue({});
    const req = makeReq('http://localhost/api/books/book-1', undefined, 'DELETE');
    const res = await bookIdDELETE(req, ctx);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
  });

  it('returns 401 when not authenticated', async () => {
    mockRequireAuth.mockResolvedValueOnce(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );
    const req = makeReq('http://localhost/api/books/book-1', undefined, 'DELETE');
    const res = await bookIdDELETE(req, ctx);
    expect(res.status).toBe(401);
  });

  it('returns 500 on prisma error', async () => {
    mockBook.delete.mockRejectedValueOnce(new Error('db'));
    const req = makeReq('http://localhost/api/books/book-1', undefined, 'DELETE');
    const res = await bookIdDELETE(req, ctx);
    expect(res.status).toBe(500);
  });
});

// =============================================================================
describe('POST /api/books/reorder', () => {
  it('updates priorities in a transaction and returns success', async () => {
    mockPrisma.$transaction.mockResolvedValue([]);
    const req = makeReq(
      'http://localhost/api/books/reorder',
      { updates: [{ id: 'b1', priority: 1 }, { id: 'b2', priority: 2 }] },
      'POST'
    );
    const res = await reorderPOST(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(mockPrisma.$transaction).toHaveBeenCalled();
  });

  it('returns 400 when updates array is missing', async () => {
    const req = makeReq('http://localhost/api/books/reorder', {}, 'POST');
    const res = await reorderPOST(req);
    expect(res.status).toBe(400);
  });

  it('returns 400 when updates is not an array', async () => {
    const req = makeReq('http://localhost/api/books/reorder', { updates: 'bad' }, 'POST');
    const res = await reorderPOST(req);
    expect(res.status).toBe(400);
  });

  it('returns 401 when not authenticated', async () => {
    mockRequireAuth.mockResolvedValueOnce(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );
    const req = makeReq(
      'http://localhost/api/books/reorder',
      { updates: [] },
      'POST'
    );
    const res = await reorderPOST(req);
    expect(res.status).toBe(401);
  });

  it('returns 500 on transaction error', async () => {
    mockPrisma.$transaction.mockRejectedValueOnce(new Error('tx failed'));
    const req = makeReq(
      'http://localhost/api/books/reorder',
      { updates: [{ id: 'b1', priority: 1 }] },
      'POST'
    );
    const res = await reorderPOST(req);
    expect(res.status).toBe(500);
  });
});

// =============================================================================
describe('GET /api/books/search', () => {
  it('returns 400 when neither q nor isbn param is provided', async () => {
    const req = makeReq('http://localhost/api/books/search');
    const res = await searchGET(req);
    expect(res.status).toBe(400);
  });

  it('searches by text query and returns results', async () => {
    mockSearchBooks.mockResolvedValue([{ title: 'Dune', author: 'Frank Herbert' }]);
    const req = makeReq('http://localhost/api/books/search?q=Dune');
    const res = await searchGET(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.count).toBe(1);
    expect(data.results[0].title).toBe('Dune');
    expect(data.query).toBe('Dune');
  });

  it('searches by ISBN and returns a single result', async () => {
    mockSearchByISBN.mockResolvedValue({ title: 'Dune', isbn: '9780441013593' });
    const req = makeReq('http://localhost/api/books/search?isbn=9780441013593');
    const res = await searchGET(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.count).toBe(1);
  });

  it('returns empty results when ISBN not found', async () => {
    mockSearchByISBN.mockResolvedValue(null);
    const req = makeReq('http://localhost/api/books/search?isbn=0000000000');
    const res = await searchGET(req);
    const data = await res.json();
    expect(data.count).toBe(0);
    expect(data.results).toEqual([]);
  });

  it('returns 500 on error', async () => {
    mockSearchBooks.mockRejectedValueOnce(new Error('api down'));
    const req = makeReq('http://localhost/api/books/search?q=test');
    const res = await searchGET(req);
    expect(res.status).toBe(500);
  });
});

// =============================================================================
describe('POST /api/books/enrich', () => {
  it('enriches books missing cover/summary', async () => {
    const book = { id: 'b1', title: 'Dune', author: 'Frank Herbert', coverImageUrl: null, summary: null };
    mockBook.findMany.mockResolvedValue([book]);
    mockFindMetadata.mockResolvedValue({ summary: 'Epic tale', coverImageUrl: 'cover.jpg', apiSource: 'ol' });
    mockBook.update.mockResolvedValue({ ...book, summary: 'Epic tale', coverImageUrl: 'cover.jpg' });

    const req = makeReq('http://localhost/api/books/enrich', {}, 'POST');
    const res = await enrichPOST(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.enriched).toBe(1);
    expect(data.success).toBe(true);
  });

  it('skips books that already have both cover and summary', async () => {
    const book = { id: 'b1', title: 'Dune', author: 'Frank Herbert', coverImageUrl: 'c.jpg', summary: 'S' };
    mockBook.findMany.mockResolvedValue([book]);

    const req = makeReq('http://localhost/api/books/enrich', {}, 'POST');
    const res = await enrichPOST(req);
    const data = await res.json();
    expect(data.skipped).toBeGreaterThanOrEqual(1);
    expect(data.enriched).toBe(0);
  });

  it('enriches specific book by id when bookId provided', async () => {
    const book = { id: 'b1', title: 'Dune', author: 'F', coverImageUrl: null, summary: null };
    mockBook.findUnique.mockResolvedValue(book);
    mockFindMetadata.mockResolvedValue({ summary: 'desc', coverImageUrl: 'img.jpg', apiSource: 'gb' });
    mockBook.update.mockResolvedValue({});

    const req = makeReq('http://localhost/api/books/enrich', { bookId: 'b1' }, 'POST');
    const res = await enrichPOST(req);
    expect(res.status).toBe(200);
    expect(mockBook.findUnique).toHaveBeenCalledWith({ where: { id: 'b1' } });
  });

  it('returns 500 on top-level error', async () => {
    mockBook.findMany.mockRejectedValueOnce(new Error('db down'));
    const req = makeReq('http://localhost/api/books/enrich', {}, 'POST');
    const res = await enrichPOST(req);
    expect(res.status).toBe(500);
  });
});

// =============================================================================
describe('POST /api/books metadata lookup', () => {
  const add = (body: object) =>
    booksPOST(makeReq('http://localhost/api/books', body, 'POST'));
  const saved = () => mockBook.create.mock.calls[0][0].data;

  beforeEach(() => mockBook.create.mockImplementation(async ({ data }) => data));

  it('fills in a cover and synopsis when only title and author are sent', async () => {
    mockFindMetadata.mockResolvedValue({
      coverImageUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
      summary: 'Found synopsis',
      totalPages: 320,
      apiSource: 'combined',
    });
    const res = await add({ title: 'The Castle', author: 'Jon Ronson' });
    expect(res.status).toBe(201);
    expect(saved()).toMatchObject({
      title: 'The Castle',
      author: 'Jon Ronson',
      coverImageUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
      summary: 'Found synopsis',
      totalPages: 320,
      apiSource: 'combined',
    });
  });

  it('keeps everything the caller supplied', async () => {
    mockFindMetadata.mockResolvedValue({
      coverImageUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
      summary: 'Found synopsis',
      totalPages: 320,
      apiSource: 'combined',
    });
    await add({
      title: 'The Castle', author: 'Jon Ronson', summary: 'My synopsis',
      totalPages: 200, status: 'READING', mediaTypes: 'EBOOK', rating: 4,
    });
    expect(saved()).toMatchObject({
      summary: 'My synopsis', totalPages: 200, status: 'READING', mediaTypes: 'EBOOK', rating: 4,
    });
  });

  it('skips the lookup when cover, synopsis and category are all supplied', async () => {
    await add({
      title: 'A', author: 'B', summary: 'S', category: 'FICTION',
      coverImageUrl: 'https://covers.openlibrary.org/b/id/2-L.jpg',
    });
    expect(mockFindMetadata).not.toHaveBeenCalled();
  });

  it('still saves the book when nothing is found', async () => {
    const res = await add({ title: 'Obscure', author: 'Nobody' });
    expect(res.status).toBe(201);
    expect(mockBook.create).toHaveBeenCalledTimes(1);
  });

  it('ignores a page count lower than the progress supplied', async () => {
    mockFindMetadata.mockResolvedValue({ summary: 'S', totalPages: 100 });
    await add({ title: 'A', author: 'B', currentPage: 150 });
    expect(saved().totalPages).toBeUndefined();
  });
});

// =============================================================================
describe("automatic dates on New Year's Eve", () => {
  // 8pm Pacific on Dec 31 is already Jan 1 in UTC.
  beforeEach(() => jest.useFakeTimers({ now: new Date('2027-01-01T04:00:00Z'), doNotFake: ['nextTick', 'setImmediate'] }));
  afterEach(() => jest.useRealTimers());
  const newYearsEve = new Date('2026-12-31T00:00:00.000Z');

  it('dates a book marked finished to Dec 31', async () => {
    mockBook.findUnique.mockResolvedValue({
      id: 'book-1', status: 'READING', dateStarted: new Date('2026-12-31T18:00:00Z'), dateFinished: null, totalPages: null,
    });
    mockBook.update.mockResolvedValue({ id: 'book-1' });
    const res = await bookIdPATCH(
      makeReq('http://localhost/api/books/book-1', { status: 'FINISHED' }, 'PATCH'),
      { params: Promise.resolve({ id: 'book-1' }) }
    );
    expect(res.status).toBe(200);
    expect(mockBook.update.mock.calls[0][0].data.dateFinished).toEqual(newYearsEve);
  });

  it.each([['FINISHED', 'dateFinished'], ['READING', 'dateStarted']])(
    'dates a book added as %s to Dec 31', async (status, field) => {
      mockBook.create.mockImplementation(async ({ data }) => data);
      await booksPOST(makeReq('http://localhost/api/books', { title: 'A', author: 'B', status }, 'POST'));
      expect(mockBook.create.mock.calls[0][0].data[field]).toEqual(newYearsEve);
    }
  );
});
