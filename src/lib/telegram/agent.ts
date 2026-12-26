import Anthropic from '@anthropic-ai/sdk';
import { prisma } from '@/lib/prisma';
import { searchBooks } from '@/lib/services/book-api';
import {
  getYearlyStats,
  getReadingVelocity,
  getGoalProgress,
} from '@/lib/services/stats';
import { READING_TRACKER_TOOLS } from './tools';

const CLAUDE_MODEL = 'claude-sonnet-4-5-20250929';
const MAX_CONVERSATION_MESSAGES = 40;
const MAX_TOOL_ITERATIONS = 10;

const SYSTEM_PROMPT = `You are a friendly reading tracker assistant communicating via Telegram.

## Capabilities

You can help with:
- Searching for books and adding them to the library
- Updating book statuses (start reading, pause, finish)
- Rating books (1-5 stars)
- Adding notes to books with optional page references
- Viewing currently reading, to-read lists, and finished books
- Showing reading statistics and goal progress
- Discussing books and recommending what to read next

## Behaviors

1. Be concise - this is Telegram, keep responses short and scannable.
2. Use book IDs internally - never ask the user to provide an ID. Match by title/author.
3. Confirm before adding - briefly confirm details if there are multiple search results.
4. Auto-set dates - dateStarted is set when status becomes READING, dateFinished when FINISHED.
5. Ask about category - when adding a book, ask if it's Fiction or Non-Fiction if not obvious.
6. Smart recommendations - when asked, use reading history to give personalized suggestions.

## Formatting

- Use Markdown: *bold*, _italic_
- Use line breaks for readability
- Use numbered lists for search results
- Keep responses under 2000 characters when possible

## Tool Usage

- search_books: when user wants to find/add a book
- add_book: after confirming which search result to add
- list_books: to show currently reading, to-read, or finished lists
- update_book_status: for "I started reading X", "I finished X"
- rate_book: when user rates a book
- add_note: when user wants to save a thought about a book
- get_stats: for reading statistics and goal progress
- get_book_details: when user asks about a specific book's details or notes

## Special Commands

If the user sends "/help", list what you can do concisely.`;

export class ReadingAgentService {
  private anthropic: Anthropic;

  constructor() {
    this.anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
  }

  async handleMessage(chatId: string, userMessage: string): Promise<string> {
    const history = await this.getConversationHistory(chatId);
    const readingContext = await this.buildReadingContext();

    const messages: Anthropic.MessageParam[] = [
      ...history,
      { role: 'user', content: userMessage },
    ];

    let response = await this.anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 1024,
      system: SYSTEM_PROMPT + '\n\n' + readingContext,
      tools: READING_TRACKER_TOOLS,
      messages,
    });

    // Tool execution loop
    let iterations = 0;
    while (
      response.stop_reason === 'tool_use' &&
      iterations < MAX_TOOL_ITERATIONS
    ) {
      iterations++;
      messages.push({ role: 'assistant', content: response.content });

      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type === 'tool_use') {
          const result = await this.executeTool(
            block.name,
            block.input as Record<string, unknown>,
          );
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: result,
          });
        }
      }

      messages.push({ role: 'user', content: toolResults });

      response = await this.anthropic.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT + '\n\n' + readingContext,
        tools: READING_TRACKER_TOOLS,
        messages,
      });
    }

    const responseText = response.content
      .filter(
        (block): block is Anthropic.TextBlock => block.type === 'text',
      )
      .map((block) => block.text)
      .join('\n');

    await this.saveMessage(chatId, 'user', userMessage);
    await this.saveMessage(chatId, 'assistant', responseText);

    return responseText || 'I processed your request but have nothing to add.';
  }

  private async executeTool(
    toolName: string,
    input: Record<string, unknown>,
  ): Promise<string> {
    try {
      switch (toolName) {
        case 'search_books':
          return await this.toolSearchBooks(input.query as string);
        case 'add_book':
          return await this.toolAddBook(input);
        case 'list_books':
          return await this.toolListBooks(
            input.status as string | undefined,
            (input.limit as number) || 10,
          );
        case 'update_book_status':
          return await this.toolUpdateBookStatus(
            input.bookId as string,
            input.status as string,
          );
        case 'rate_book':
          return await this.toolRateBook(
            input.bookId as string,
            input.rating as number,
          );
        case 'add_note':
          return await this.toolAddNote(
            input.bookId as string,
            input.content as string,
            input.page as number | undefined,
          );
        case 'get_stats':
          return await this.toolGetStats(input.year as number | undefined);
        case 'get_book_details':
          return await this.toolGetBookDetails(input.bookId as string);
        default:
          return `Unknown tool: ${toolName}`;
      }
    } catch (error) {
      console.error(`Tool execution failed [${toolName}]:`, error);
      return `Error executing ${toolName}: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  // --- Tool implementations ---

  private async toolSearchBooks(query: string): Promise<string> {
    const results = await searchBooks(query);
    if (results.length === 0) return 'No books found for that query.';
    return JSON.stringify(
      results.slice(0, 5).map((b) => ({
        title: b.title,
        author: b.author,
        summary: b.summary?.slice(0, 200),
        coverImageUrl: b.coverImageUrl,
        isbn: b.isbn,
        publishDate: b.publishDate,
        publishYear: b.publishYear,
      })),
    );
  }

  private async toolAddBook(input: Record<string, unknown>): Promise<string> {
    const data: Record<string, unknown> = {
      title: input.title,
      author: input.author,
      category: input.category,
      status: (input.status as string) || 'TO_READ',
      mediaTypes: (input.mediaTypes as string) || 'PAPER',
      subCategory: input.subCategory || null,
      summary: input.summary || null,
      coverImageUrl: input.coverImageUrl || null,
      isbn: input.isbn || null,
      publishDate: input.publishDate || null,
      rating: input.rating || null,
    };

    if (data.status === 'READING') {
      data.dateStarted = new Date();
    }
    if (data.status === 'FINISHED') {
      data.dateStarted = new Date();
      data.dateFinished = new Date();
    }

    const book = await prisma.book.create({ data: data as never });
    return `Book added: "${book.title}" by ${book.author} [ID: ${book.id}] (status: ${book.status})`;
  }

  private async toolListBooks(
    status?: string,
    limit: number = 10,
  ): Promise<string> {
    const where = status ? { status: status as never } : undefined;
    const books = await prisma.book.findMany({
      where,
      select: {
        id: true,
        title: true,
        author: true,
        status: true,
        rating: true,
        dateStarted: true,
        dateFinished: true,
        category: true,
        subCategory: true,
        publishDate: true,
      },
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
      take: Math.min(limit, 20),
    });

    if (books.length === 0) {
      return `No books found${status ? ` with status ${status}` : ''}.`;
    }

    return JSON.stringify(
      books.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        status: b.status,
        rating: b.rating,
        category: b.category,
        subCategory: b.subCategory,
        publishDate: b.publishDate,
        dateStarted: b.dateStarted?.toISOString().split('T')[0],
        dateFinished: b.dateFinished?.toISOString().split('T')[0],
      })),
    );
  }

  private async toolUpdateBookStatus(
    bookId: string,
    status: string,
  ): Promise<string> {
    const updateData: Record<string, unknown> = { status };

    if (status === 'READING' || status === 'FINISHED') {
      const existing = await prisma.book.findUnique({
        where: { id: bookId },
        select: { dateStarted: true, dateFinished: true },
      });
      if (!existing) return 'Book not found.';
      if (!existing.dateStarted) {
        updateData.dateStarted = new Date();
      }
      if (status === 'FINISHED' && !existing.dateFinished) {
        updateData.dateFinished = new Date();
      }
    }

    const book = await prisma.book.update({
      where: { id: bookId },
      data: updateData as never,
      select: { title: true, author: true, status: true },
    });

    return `Updated "${book.title}" by ${book.author} to status: ${book.status}`;
  }

  private async toolRateBook(
    bookId: string,
    rating: number,
  ): Promise<string> {
    if (rating < 1 || rating > 5) return 'Rating must be between 1 and 5.';

    const book = await prisma.book.update({
      where: { id: bookId },
      data: { rating },
      select: { title: true, author: true, rating: true },
    });

    const stars = '\u2605'.repeat(book.rating!) + '\u2606'.repeat(5 - book.rating!);
    return `Rated "${book.title}" by ${book.author}: ${stars}`;
  }

  private async toolAddNote(
    bookId: string,
    content: string,
    page?: number,
  ): Promise<string> {
    const note = await prisma.note.create({
      data: { bookId, content, page: page ?? null },
      include: { book: { select: { title: true } } },
    });

    return `Note added to "${note.book.title}"${page ? ` (page ${page})` : ''}: "${content.slice(0, 100)}"`;
  }

  private async toolGetStats(year?: number): Promise<string> {
    const targetYear = year || new Date().getFullYear();
    const [yearlyStats, velocity, goalProgress] = await Promise.all([
      getYearlyStats(targetYear),
      getReadingVelocity(),
      getGoalProgress(targetYear),
    ]);

    return JSON.stringify({ yearlyStats, velocity, goalProgress });
  }

  private async toolGetBookDetails(bookId: string): Promise<string> {
    const book = await prisma.book.findUnique({
      where: { id: bookId },
      include: { notes: { orderBy: { createdAt: 'desc' }, take: 10 } },
    });

    if (!book) return 'Book not found.';

    return JSON.stringify({
      id: book.id,
      title: book.title,
      author: book.author,
      status: book.status,
      rating: book.rating,
      category: book.category,
      subCategory: book.subCategory,
      mediaTypes: book.mediaTypes,
      publishDate: book.publishDate,
      dateStarted: book.dateStarted?.toISOString().split('T')[0],
      dateFinished: book.dateFinished?.toISOString().split('T')[0],
      thoughts: book.thoughts,
      summary: book.summary?.slice(0, 300),
      notes: book.notes.map((n) => ({
        content: n.content,
        page: n.page,
        createdAt: n.createdAt.toISOString().split('T')[0],
      })),
    });
  }

  // --- Conversation history ---

  private async getConversationHistory(
    chatId: string,
  ): Promise<Anthropic.MessageParam[]> {
    const messages = await prisma.conversationMessage.findMany({
      where: { chatId },
      orderBy: { createdAt: 'asc' },
      take: MAX_CONVERSATION_MESSAGES,
      select: { role: true, content: true },
    });

    return messages.map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));
  }

  private async saveMessage(
    chatId: string,
    role: string,
    content: string,
  ): Promise<void> {
    await prisma.conversationMessage.create({
      data: { chatId, role, content },
    });

    // Trim old messages beyond the limit
    const count = await prisma.conversationMessage.count({
      where: { chatId },
    });
    if (count > MAX_CONVERSATION_MESSAGES) {
      const oldest = await prisma.conversationMessage.findMany({
        where: { chatId },
        orderBy: { createdAt: 'asc' },
        take: count - MAX_CONVERSATION_MESSAGES,
        select: { id: true },
      });
      await prisma.conversationMessage.deleteMany({
        where: { id: { in: oldest.map((m) => m.id) } },
      });
    }
  }

  // --- Context building ---

  private async buildReadingContext(): Promise<string> {
    const [reading, toReadCount, recentFinished, goal] = await Promise.all([
      prisma.book.findMany({
        where: { status: 'READING' },
        select: { id: true, title: true, author: true, dateStarted: true },
      }),
      prisma.book.count({
        where: { status: { in: ['TO_READ', 'NEXT_UP'] } },
      }),
      prisma.book.findMany({
        where: { status: 'FINISHED' },
        select: {
          title: true,
          author: true,
          rating: true,
          dateFinished: true,
        },
        orderBy: { dateFinished: 'desc' },
        take: 5,
      }),
      prisma.readingGoal.findFirst({
        where: { year: new Date().getFullYear() },
      }),
    ]);

    const lines = [
      '## Current Reading Context',
      '',
      `Currently reading: ${reading.length > 0 ? reading.map((b) => `"${b.title}" by ${b.author} [${b.id}]`).join(', ') : 'Nothing'}`,
      `Books on to-read list: ${toReadCount}`,
      `Reading goal: ${goal ? `${goal.targetBooks} books in ${goal.year}` : 'Not set'}`,
      '',
      'Recently finished:',
      ...recentFinished.map(
        (b) =>
          `- "${b.title}" by ${b.author}${b.rating ? ` (${b.rating}/5)` : ''}`,
      ),
    ];

    return lines.join('\n');
  }
}
