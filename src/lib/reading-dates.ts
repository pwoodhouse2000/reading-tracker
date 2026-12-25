/**
 * Start and finish dates are calendar days, stored as midnight UTC on that day.
 * "Today" and "this year" follow the reader's time zone, not the server's UTC
 * clock: otherwise a book finished after 4pm Pacific on New Year's Eve would
 * count towards the next year.
 */
export const READER_TIME_ZONE = 'America/Los_Angeles';

const DAY_ONLY = /^(\d{4}-\d{2}-\d{2})(T00:00(:00(\.0+)?)?Z)?$/;
const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

function dayInReaderZone(instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: READER_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * The calendar day a date refers to, as midnight UTC. Bare days are kept as
 * they are; an actual moment in time becomes the reader's day at that moment.
 */
export function readingDay(value: Date | string): Date {
  const text = value instanceof Date ? value.toISOString() : value.trim();
  const day = DAY_ONLY.exec(text);
  if (day) return new Date(`${day[1]}T00:00:00.000Z`);
  // A clock time with no zone is already the reader's own day.
  if (/^\d{4}-\d{2}-\d{2}T/.test(text) && !HAS_OFFSET.test(text)) {
    return new Date(`${text.slice(0, 10)}T00:00:00.000Z`);
  }
  return new Date(`${dayInReaderZone(new Date(text))}T00:00:00.000Z`);
}

export function readingToday(now: Date = new Date()): Date {
  return new Date(`${dayInReaderZone(now)}T00:00:00.000Z`);
}

export function currentReadingYear(now: Date = new Date()): number {
  return readingToday(now).getUTCFullYear();
}

export function startOfReadingYear(year: number): Date {
  return new Date(Date.UTC(year, 0, 1));
}

export function formatReadingDay(
  value: Date | string,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'numeric', day: 'numeric' }
): string {
  return readingDay(value).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
}
