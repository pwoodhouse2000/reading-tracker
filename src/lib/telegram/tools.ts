import type Anthropic from '@anthropic-ai/sdk';

export const READING_TRACKER_TOOLS: Anthropic.Tool[] = [
  {
    name: 'search_books',
    description:
      'Search for books by title, author, or keyword using Open Library and Google Books APIs. Returns matching books with metadata. Use this when the user wants to find a book to add.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: {
          type: 'string',
          description: 'Search query - book title, author name, or keywords',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'add_book',
    description:
      'Add a new book to the reading library. Requires title and author at minimum. Category must be FICTION or NON_FICTION. Status defaults to TO_READ.',
    input_schema: {
      type: 'object' as const,
      properties: {
        title: { type: 'string', description: 'Book title' },
        author: { type: 'string', description: 'Author name' },
        category: {
          type: 'string',
          enum: ['FICTION', 'NON_FICTION'],
          description: 'Book category',
        },
        subCategory: {
          type: 'string',
          description:
            'Sub-category (e.g., "Science Fiction", "Biography", "Psychology")',
        },
        status: {
          type: 'string',
          enum: ['TO_READ', 'NEXT_UP', 'READING', 'FINISHED'],
          description: 'Reading status. Defaults to TO_READ.',
        },
        mediaTypes: {
          type: 'string',
          description:
            'Comma-separated media types: PAPER, AUDIOBOOK, EBOOK. Defaults to PAPER.',
        },
        summary: { type: 'string', description: 'Book summary/description' },
        coverImageUrl: { type: 'string', description: 'URL to cover image' },
        isbn: { type: 'string', description: 'ISBN identifier' },
        publishDate: {
          type: 'string',
          description: 'Publication date e.g. "2024-03-15" or "2024"',
        },
        rating: {
          type: 'number',
          description: 'Rating 1-5. Only set for FINISHED books.',
        },
      },
      required: ['title', 'author', 'category'],
    },
  },
  {
    name: 'list_books',
    description:
      'List books from the library with optional status filter. Returns books with their current status, rating, and dates.',
    input_schema: {
      type: 'object' as const,
      properties: {
        status: {
          type: 'string',
          enum: ['TO_READ', 'NEXT_UP', 'READING', 'PAUSED', 'FINISHED'],
          description: 'Filter by reading status. Omit to list all books.',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of books to return. Default 10.',
        },
      },
      required: [],
    },
  },
  {
    name: 'update_book_status',
    description:
      "Update a book's reading status. Automatically sets dateStarted when changing to READING and dateFinished when changing to FINISHED.",
    input_schema: {
      type: 'object' as const,
      properties: {
        bookId: { type: 'string', description: 'The book ID' },
        status: {
          type: 'string',
          enum: ['TO_READ', 'NEXT_UP', 'READING', 'PAUSED', 'FINISHED'],
          description: 'New reading status',
        },
      },
      required: ['bookId', 'status'],
    },
  },
  {
    name: 'rate_book',
    description: 'Rate a book from 1 to 5 stars.',
    input_schema: {
      type: 'object' as const,
      properties: {
        bookId: { type: 'string', description: 'The book ID' },
        rating: {
          type: 'number',
          description: 'Rating from 1 to 5 stars',
        },
      },
      required: ['bookId', 'rating'],
    },
  },
  {
    name: 'add_note',
    description:
      'Add a note or annotation to a book. Can optionally include a page number reference.',
    input_schema: {
      type: 'object' as const,
      properties: {
        bookId: { type: 'string', description: 'The book ID' },
        content: { type: 'string', description: 'Note content' },
        page: {
          type: 'number',
          description: 'Optional page number reference',
        },
      },
      required: ['bookId', 'content'],
    },
  },
  {
    name: 'get_stats',
    description:
      'Get reading statistics for a given year. Returns books finished, average rating, category breakdown, reading velocity, and goal progress.',
    input_schema: {
      type: 'object' as const,
      properties: {
        year: {
          type: 'number',
          description: 'Year to get stats for. Defaults to current year.',
        },
      },
      required: [],
    },
  },
  {
    name: 'get_book_details',
    description:
      'Get full details for a specific book including all notes, status, rating, dates, and thoughts.',
    input_schema: {
      type: 'object' as const,
      properties: {
        bookId: { type: 'string', description: 'The book ID' },
      },
      required: ['bookId'],
    },
  },
];
