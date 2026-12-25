import { currentReadingYear, formatReadingDay, readingDay, readingToday } from '@/lib/reading-dates';
import { validateBook, validateProgress } from '@/lib/book-validation';

const iso = (date: Date) => date.toISOString().slice(0, 10);

describe('today follows Pacific time', () => {
  it.each([
    ['just before 4pm on New Year\'s Eve', '2026-12-31T23:59:00Z', '2026-12-31', 2026],
    ['8pm on New Year\'s Eve', '2027-01-01T04:00:00Z', '2026-12-31', 2026],
    ['a minute to midnight', '2027-01-01T07:59:00Z', '2026-12-31', 2026],
    ['midnight', '2027-01-01T08:00:00Z', '2027-01-01', 2027],
    ['a summer evening (daylight time)', '2026-07-24T06:59:00Z', '2026-07-23', 2026],
    ['midnight in summer', '2026-07-24T07:00:00Z', '2026-07-24', 2026],
  ])('%s', (_name, now, day, year) => {
    expect(readingToday(new Date(now)).toISOString()).toBe(`${day}T00:00:00.000Z`);
    expect(currentReadingYear(new Date(now))).toBe(year);
  });
});

describe('readingDay', () => {
  it.each([
    ['a bare day', '2026-12-31', '2026-12-31'],
    ['a stored day', '2026-12-31T00:00:00.000Z', '2026-12-31'],
    ['an evening timestamp', '2026-11-02T04:53:16.817Z', '2026-11-01'],
    ['a timestamp with an offset', '2026-12-31T21:30:00-08:00', '2026-12-31'],
    ['midnight with an offset', '2026-12-31T00:00:00-08:00', '2026-12-31'],
    ['a clock time with no zone', '2026-12-31T21:30:00', '2026-12-31'],
  ])('reads %s', (_name, value, day) => expect(iso(readingDay(value))).toBe(day));

  it('gives the same answer for a stored Date', () => {
    expect(iso(readingDay(new Date('2026-12-31T00:00:00Z')))).toBe('2026-12-31');
    expect(iso(readingDay(new Date('2026-11-02T04:53:16Z')))).toBe('2026-11-01');
  });

  it('formats the day without shifting it', () => {
    expect(formatReadingDay('2026-12-31')).toBe('12/31/2026');
  });
});

describe('validation', () => {
  it('stores the Pacific day for a supplied timestamp', () => {
    expect(validateBook({ dateFinished: '2027-01-01T04:00:00Z' }).dateFinished).toEqual(
      new Date('2026-12-31T00:00:00Z')
    );
  });
  it('allows finishing on the day a book was started, even if the start has a time', () => {
    expect(() =>
      validateProgress({
        dateStarted: new Date('2026-12-25T18:25:26Z'),
        dateFinished: new Date('2026-12-25T00:00:00Z'),
      })
    ).not.toThrow();
  });
  it('still rejects finishing before starting', () => {
    expect(() =>
      validateProgress({ dateStarted: new Date('2026-12-25T18:25:26Z'), dateFinished: '2026-12-24' })
    ).toThrow('Finish date cannot be before start date');
  });
});
