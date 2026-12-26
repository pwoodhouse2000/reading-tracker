import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth-guard';
import { isAuthenticated } from '@/lib/auth';
import { bookForViewer, privateHeaders } from '@/lib/privacy';
import { InputError, statuses, validateBook, validateProgress } from '@/lib/book-validation';
import { findBookMetadata } from '@/lib/services/book-metadata';
import { Prisma } from '@prisma/client';
import { readingToday } from '@/lib/reading-dates';
import { categoryFromGenre } from '@/lib/genre';
import { findDuplicate } from '@/lib/book-match';
import { STATUS_LABELS } from '@/lib/constants';

// GET /api/books - List all books with optional filters
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    if (status && !statuses.includes(status as typeof statuses[number])) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });

    const books = await prisma.book.findMany({
      where: status ? { status: status as any } : undefined,
      include: { notes: true },
      orderBy: [
        { priority: 'asc' },
        { createdAt: 'desc' },
      ],
    });

    const admin = await isAuthenticated();
    return NextResponse.json(books.map(b => bookForViewer(b, admin)), { headers: privateHeaders });
  } catch (error) {
    console.error('Error fetching books:', error);
    return NextResponse.json(
      { error: 'Failed to fetch books' },
      { status: 500 }
    );
  }
}

// POST /api/books - Create new book (requires auth)
export async function POST(request: NextRequest) {
  const authError = await requireAuth();
  if (authError) return authError;
  
  try {
    const { allowDuplicate, ...input } = Object(await request.json());
    const body = validateBook(input, true) as Prisma.BookUncheckedCreateInput;
    if (body.status === 'READING' && !body.dateStarted) body.dateStarted = readingToday();
    if (body.status === 'FINISHED' && !body.dateFinished) body.dateFinished = readingToday();
    validateProgress(body);

    if (allowDuplicate !== true) {
      const library = await prisma.book.findMany({
        select: { id: true, title: true, author: true, isbn: true, status: true },
      });
      const duplicate = findDuplicate(body, library);
      if (duplicate) {
        const { id, title, author, status } = duplicate;
        // Worded for agents such as Bookworm, which act on the message.
        return NextResponse.json(
          {
            error:
              `"${title}" by ${author} is already in the library (${STATUS_LABELS[status]}), so nothing was added. ` +
              `To change it, send PATCH /api/books/${id}. ` +
              `If this really is a different book, send it again with "allowDuplicate": true.`,
            duplicate: { id, title, author, status },
          },
          { status: 409 }
        );
      }
    }

    // Convert date strings to Date objects if provided
    let dateStarted = body.dateStarted;
    let dateFinished = body.dateFinished;

    if (dateStarted && typeof dateStarted === 'string') {
      dateStarted = new Date(dateStarted);
    }
    if (dateFinished && typeof dateFinished === 'string') {
      dateFinished = new Date(dateFinished);
    }

    // Convert empty strings to null
    if (dateStarted === '') dateStarted = null;
    if (dateFinished === '') dateFinished = null;

    // The web form looks books up before saving, but API callers such as
    // Bookworm send little more than a title and author. Fill in what's missing;
    // anything supplied wins, and a failed lookup never blocks the save.
    const category = body.category || categoryFromGenre(body.subCategory);
    const metadata =
      body.coverImageUrl && body.summary && category
        ? null
        : await findBookMetadata({
            title: body.title,
            author: body.author,
            isbn: body.isbn,
            mediaTypes: body.mediaTypes,
          });
    // Don't let an edition's page count contradict progress already supplied.
    const foundPages =
      body.currentPage && metadata?.totalPages && body.currentPage > metadata.totalPages
        ? undefined
        : metadata?.totalPages;

    const book = await prisma.book.create({
      data: {
        title: body.title,
        author: body.author,
        mediaTypes: body.mediaTypes || 'PAPER',
        status: body.status || 'TO_READ',
        category: category || metadata?.category || 'NON_FICTION',
        subCategory: body.subCategory,
        summary: body.summary || metadata?.summary,
        coverImageUrl: body.coverImageUrl || metadata?.coverImageUrl,
        isbn: body.isbn,
        apiSource: body.apiSource || metadata?.apiSource,
        thoughts: body.thoughts,
        rating: body.rating,
        dateStarted,
        dateFinished,
        priority: body.priority,
        currentPage: body.currentPage,
        totalPages: body.totalPages ?? foundPages,
        audioMinutes: body.audioMinutes,
        totalAudioMinutes: body.totalAudioMinutes,
        progressPercent: body.progressPercent,
      },
    });

    return NextResponse.json(book, { status: 201 });
  } catch (error) {
    if (error instanceof InputError || error instanceof SyntaxError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error creating book:', error);
    return NextResponse.json(
      { error: 'Failed to create book' },
      { status: 500 }
    );
  }
}
