'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { RefreshCw, Search, Undo2, X } from 'lucide-react';
import { AdminOnly } from '@/components/auth/admin-only';
import { Button } from '@/components/ui/button';
import type { BookInfo } from '@/lib/services/open-library';

interface DetailsSearchProps {
  book: {
    id: string;
    title: string;
    author: string;
    mediaTypes: string;
    coverImageUrl: string | null;
    summary: string | null;
    isbn: string | null;
    totalPages: number | null;
    currentPage: number | null;
    apiSource: string | null;
  };
}

type Changes = Partial<
  Pick<
    DetailsSearchProps['book'],
    'author' | 'coverImageUrl' | 'summary' | 'isbn' | 'totalPages' | 'apiSource'
  >
>;

const isUnknown = (author: string) => /^(unknown( author)?)?$/i.test(author.trim());

function defaultQuery(title: string, author: string): string {
  // Long subtitles and co-author lists often return nothing.
  const firstAuthor = isUnknown(author) ? '' : author.split(/,|;|&|\band\b/i)[0].trim();
  return `${title.split(':')[0]} ${firstAuthor}`.trim();
}

/** What picking a search result changes. Title, status and notes never change. */
export function changesFor(book: DetailsSearchProps['book'], result: BookInfo): Changes {
  const changes: Changes = {
    // Replace both, even with nothing, so no trace of a wrong match remains.
    coverImageUrl: result.coverImageUrl || null,
    summary: result.summary || null,
    apiSource: result.apiSource || null,
  };
  // Print ISBNs and page counts don't describe an audiobook.
  if (book.mediaTypes !== 'AUDIOBOOK') {
    changes.isbn = result.isbn || null;
    if (result.pageCount && result.pageCount >= (book.currentPage ?? 0)) {
      changes.totalPages = result.pageCount;
    }
  }
  if (isUnknown(book.author) && !isUnknown(result.author)) changes.author = result.author;
  return changes;
}

export function DetailsSearch({ book }: DetailsSearchProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookInfo[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [undo, setUndo] = useState<Changes | null>(null);
  const latestSearch = useRef(0);

  const hasDetails = !!(book.coverImageUrl || book.summary);
  const complete = !!(book.coverImageUrl && book.summary);

  const search = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const thisSearch = ++latestSearch.current;
    setSearching(true);
    setError('');
    try {
      const isbn = trimmed.replace(/[-\s]/g, '');
      const params: Record<string, string> = /^(\d{13}|\d{9}[\dXx])$/.test(isbn) ? { isbn } : { q: trimmed };
      const response = await fetch(`/api/books/search?${new URLSearchParams(params)}`);
      if (!response.ok) throw new Error('Search failed');
      const data = await response.json();
      if (thisSearch === latestSearch.current) setResults(data.results || []);
    } catch (err) {
      console.error('Error searching for book details:', err);
      if (thisSearch === latestSearch.current) {
        setResults(null);
        setError('The search did not work. Please try again.');
      }
    } finally {
      if (thisSearch === latestSearch.current) setSearching(false);
    }
  };

  const openPanel = () => {
    const text = defaultQuery(book.title, book.author);
    setQuery(text);
    setResults(null);
    setMessage('');
    setUndo(null);
    setOpen(true);
    void search(text);
  };

  const closePanel = () => {
    latestSearch.current++;
    setSearching(false);
    setError('');
    setOpen(false);
  };

  const save = async (changes: Changes, done: string, canUndo: boolean) => {
    const previous = Object.fromEntries(
      Object.keys(changes).map((key) => [key, book[key as keyof Changes]])
    ) as Changes;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/books/${book.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Details were not saved. Please try again.');
      }
      setMessage(done);
      setUndo(canUndo ? previous : null);
      closePanel();
      router.refresh();
    } catch (err) {
      console.error('Error saving book details:', err);
      setError(err instanceof Error ? err.message : 'Details were not saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminOnly>
      <div className="mt-6 space-y-3">
        {!open && (
          <Button variant="outline" size="sm" onClick={openPanel} disabled={saving}>
            <Search className="h-4 w-4 mr-2" />
            {complete ? 'Wrong book? Search again' : 'Find details'}
          </Button>
        )}

        {message && !open && (
          <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>{message}</span>
            {undo && (
              <Button
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => save(undo, 'Previous details restored.', false)}
              >
                <Undo2 className="h-4 w-4 mr-2" />
                Undo
              </Button>
            )}
          </div>
        )}

        {open && (
          <section aria-label="Find book details" className="rounded-2xl border-2 border-border bg-card p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Pick the right book</h2>
                <p className="text-sm text-muted-foreground">
                  This replaces the cover and synopsis. Your title, rating, dates and notes stay the same.
                </p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Close search" onClick={closePanel} className="flex-shrink-0">
                <X className="h-5 w-5" />
              </Button>
            </div>

            <form
              className="flex flex-col sm:flex-row gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void search(query);
              }}
            >
              <input
                type="search"
                aria-label="Title, author or ISBN"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="min-w-0 flex-1 px-4 py-2 border-2 border-input rounded-xl bg-background text-foreground focus:border-primary focus:ring-0"
              />
              <Button type="submit" disabled={searching || saving || !query.trim()}>
                <RefreshCw className={`h-4 w-4 mr-2 ${searching ? 'animate-spin' : ''}`} />
                {searching ? 'Searching...' : 'Search'}
              </Button>
            </form>

            {results && !searching && results.length === 0 && (
              <p role="status" className="text-sm text-muted-foreground">
                No books found. Try fewer words, or paste the ISBN.
              </p>
            )}

            {results && results.length > 0 && (
              <ul aria-label="Search results" className={`max-h-[28rem] overflow-y-auto divide-y divide-border ${searching ? 'opacity-50' : ''}`}>
                {results.map((result, index) => (
                  <li key={`${result.title}-${result.author}-${index}`} className="py-3 flex gap-4">
                    <div className="relative w-14 h-20 flex-shrink-0 rounded-lg overflow-hidden bg-muted">
                      {result.coverImageUrl ? (
                        <Image src={result.coverImageUrl} alt="" fill sizes="56px" className="object-cover" />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-center text-xs text-muted-foreground">
                          No cover
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm line-clamp-2">{result.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {[result.author, result.publishYear].filter(Boolean).join(' · ')}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {result.summary || 'No synopsis'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="self-center flex-shrink-0"
                      disabled={saving || searching}
                      aria-label={`Use ${result.title} by ${result.author}`}
                      onClick={() => save(changesFor(book, result), `Now using details from "${result.title}" by ${result.author}.`, true)}
                    >
                      Use this
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {hasDetails && (
              <Button
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() =>
                  save({ coverImageUrl: null, summary: null, apiSource: null }, 'Cover and synopsis removed.', true)
                }
              >
                None of these, clear details
              </Button>
            )}
          </section>
        )}

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    </AdminOnly>
  );
}
