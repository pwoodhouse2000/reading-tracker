import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/books/status-badge';
import { RatingStars } from '@/components/books/rating-stars';
import { Badge } from '@/components/ui/badge';
import { BookEditButton, AddDetailsButton } from '@/components/books/admin-actions';
import { NoteList } from '@/components/notes/note-list';
import { ArrowLeft, BookOpen, Headphones, Tablet, Calendar, Clock, Sparkles, Quote, BookMarked } from 'lucide-react';
import { PageProgress } from '@/components/books/page-progress';
import { parseMediaTypes } from '@/lib/constants';
import { isAuthenticated } from '@/lib/auth';
import { bookForViewer } from '@/lib/privacy';
import { DetailsSearch } from '@/components/books/details-search';
import { ReadingControls } from '@/components/books/reading-controls';
import { formatReadingDay } from '@/lib/reading-dates';

interface BookDetailPageProps {
  params: Promise<{ id: string }>;
}

const mediaTypeConfig: Record<string, { label: string; icon: any }> = {
  PAPER: { label: 'Paper', icon: BookOpen },
  AUDIOBOOK: { label: 'Audiobook', icon: Headphones },
  EBOOK: { label: 'E-book', icon: Tablet },
};

// Generate gradient based on title
function getTitleGradient(title: string): string {
  const gradients = [
    'from-amber-600 via-orange-700 to-red-800',
    'from-emerald-600 via-teal-700 to-cyan-800',
    'from-violet-600 via-purple-700 to-indigo-800',
    'from-rose-600 via-pink-700 to-fuchsia-800',
    'from-sky-600 via-blue-700 to-indigo-800',
    'from-lime-600 via-green-700 to-emerald-800',
  ];
  const hash = title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return gradients[hash % gradients.length];
}

export default async function BookDetailPage({ params }: BookDetailPageProps) {
  const { id } = await params;

  const storedBook = await prisma.book.findUnique({
    where: { id },
    include: { notes: true, readingSessions: { orderBy: { createdAt: 'desc' } } },
  });

  if (!storedBook) {
    notFound();
  }
  const book = bookForViewer(storedBook, await isAuthenticated());

  const mediaTypesArray = parseMediaTypes(book.mediaTypes);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header Actions */}
      <div className="flex items-center justify-between">
        <Link href="/books">
          <Button variant="ghost" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Library
          </Button>
        </Link>
        <BookEditButton bookId={book.id} />
      </div>

      {/* Main Content */}
      <div className="grid lg:grid-cols-[300px_1fr] gap-8">
        {/* Left Column - Cover */}
        <div className="space-y-4">
          <ReadingControls book={{ id:book.id, status:book.status, audioMinutes:book.audioMinutes, totalAudioMinutes:book.totalAudioMinutes, progressPercent:book.progressPercent, mediaTypes:book.mediaTypes, readingSessions:book.readingSessions }} />
          <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden shadow-2xl">
            {book.coverImageUrl ? (
              <Image
                src={book.coverImageUrl}
                alt={book.title}
                fill
                className="object-cover"
                sizes="300px"
              />
            ) : (
              <div className={`absolute inset-0 bg-gradient-to-br ${getTitleGradient(book.title)} flex items-center justify-center p-8`}>
                <div className="text-center">
                  <p className="font-serif text-2xl font-semibold text-white/95 drop-shadow-lg">
                    {book.title}
                  </p>
                  <p className="text-white/70 mt-3">
                    {book.author}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Page Progress Card */}
          {book.status === 'READING' && (
            <Card className="border-0 shadow-lg">
              <CardContent className="p-5">
                <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-primary" />
                  Reading Progress
                </h3>
                <PageProgress
                  bookId={book.id}
                  currentPage={book.currentPage}
                  totalPages={book.totalPages}
                />
              </CardContent>
            </Card>
          )}

          {/* Quick Info Card */}
          <Card className="border-0 shadow-lg">
            <CardContent className="p-5 space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-2">Format{mediaTypesArray.length > 1 ? 's' : ''}</p>
                <div className="space-y-2">
                  {mediaTypesArray.map((mt) => {
                    const config = mediaTypeConfig[mt];
                    if (!config) return null;
                    const Icon = config.icon;
                    return (
                      <div key={mt} className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-lg">
                          <Icon className="h-5 w-5 text-primary" />
                        </div>
                        <p className="font-medium">{config.label}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {book.dateStarted && (
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                    <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Started</p>
                    <p className="font-medium">
                      {formatReadingDay(book.dateStarted, {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>
              )}

              {book.dateFinished && (
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-100 dark:bg-emerald-900 rounded-lg">
                    <Clock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Finished</p>
                    <p className="font-medium">
                      {formatReadingDay(book.dateFinished, {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>
              )}

              {book.isbn && (
                <div className="pt-3 border-t border-gray-100 dark:border-gray-700">
                  <p className="text-xs text-muted-foreground">ISBN</p>
                  <p className="font-mono text-sm">{book.isbn}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Details */}
        <div className="space-y-6">
          {/* Title & Meta - Clickable badges */}
          <div>
            <div className="flex items-start gap-3 mb-4 flex-wrap">
              <Link href={`/books?status=${book.status}`} className="hover:scale-105 transition-transform">
                <StatusBadge status={book.status} />
              </Link>
              <Link href={`/books?category=${book.category}`} className="hover:scale-105 transition-transform">
                <Badge 
                  variant="outline" 
                  className={`cursor-pointer ${
                    book.category === 'FICTION' 
                      ? 'border-violet-300 text-violet-700 bg-violet-50 hover:bg-violet-100 dark:border-violet-700 dark:text-violet-300 dark:bg-violet-950 dark:hover:bg-violet-900' 
                      : 'border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-700 dark:text-emerald-300 dark:bg-emerald-950 dark:hover:bg-emerald-900'
                  }`}
                >
                  {book.category === 'FICTION' ? 'Fiction' : 'Non-Fiction'}
                </Badge>
              </Link>
              {book.subCategory && (
                <Link href={`/books?subCategory=${encodeURIComponent(book.subCategory)}`} className="hover:scale-105 transition-transform">
                  <Badge variant="outline" className="cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700">
                    {book.subCategory}
                  </Badge>
                </Link>
              )}
            </div>
            
            <h1 className="text-4xl lg:text-5xl font-bold text-foreground leading-tight">
              {book.title}
            </h1>
            <p className="text-2xl text-muted-foreground mt-3">
              by{' '}
              <Link 
                href={`/authors/${encodeURIComponent(book.author)}`}
                className="hover:text-primary hover:underline transition-colors"
              >
                {book.author}
              </Link>
            </p>

            {book.rating && (
              <div className="mt-6">
                <RatingStars rating={book.rating} readonly size="lg" />
              </div>
            )}
            <DetailsSearch
              book={{
                id: book.id,
                title: book.title,
                author: book.author,
                mediaTypes: book.mediaTypes,
                coverImageUrl: book.coverImageUrl,
                summary: book.summary,
                isbn: book.isbn,
                totalPages: book.totalPages,
                currentPage: book.currentPage,
                apiSource: book.apiSource,
              }}
            />
          </div>

          {/* Summary */}
          {book.summary && (
            <Card className="border-0 shadow-lg">
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" />
                  Summary
                </h3>
                <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                  {book.summary}
                </p>
              </CardContent>
            </Card>
          )}

          {/* My Thoughts */}
          {book.thoughts && (
            <Card className="border-0 shadow-lg bg-gradient-to-br from-amber-50/80 to-orange-50/80 dark:from-amber-950/50 dark:to-orange-950/50">
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold mb-3 text-amber-900 dark:text-amber-200">
                  My Thoughts
                </h3>
                <p className="text-amber-800/80 dark:text-amber-100/80 leading-relaxed whitespace-pre-line">
                  {book.thoughts}
                </p>
              </CardContent>
            </Card>
          )}

          {/* Notes & Quotes */}
          <Card id="notes" className="border-0 shadow-lg dark:bg-gray-800 scroll-mt-20">
            <CardContent className="p-6">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Quote className="h-5 w-5 text-primary" />
                Notes & Quotes
                {book.notes.length > 0 && (
                  <span className="text-sm font-normal text-muted-foreground">
                    ({book.notes.length})
                  </span>
                )}
              </h3>
              <NoteList 
                notes={book.notes.map(n => ({
                  ...n,
                  createdAt: n.createdAt.toISOString(),
                }))} 
                bookId={book.id} 
              />
            </CardContent>
          </Card>

          {/* Empty state for thoughts/summary */}
          {!book.summary && !book.thoughts && (
            <Card className="border-2 border-dashed border-gray-200 dark:border-gray-700">
              <CardContent className="p-8 text-center">
                <Sparkles className="h-10 w-10 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
                <h3 className="font-semibold text-gray-600 dark:text-gray-300 mb-2">No details yet</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  A summary or thoughts about this book will appear here
                </p>
                <AddDetailsButton bookId={book.id} />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
