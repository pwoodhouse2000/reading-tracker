import { describeGoalPace, goalPace } from '@/lib/goal';

const on = (day: string) => new Date(`${day}T00:00:00.000Z`);
const text = (year: number, remaining: number, day: string) =>
  describeGoalPace(goalPace(year, remaining, on(day)));

it.each([
  ['New Year\'s Day', 2027, 50, '2027-01-01', '4.2 books/month'],
  ['mid year', 2026, 24, '2026-07-02', '4 books/month'],
  ['the end of November', 2026, 10, '2026-11-30', '9.5 books/month'],
  ['the start of December', 2026, 17, '2026-12-01', '17 more books by Dec 31'],
  ['late December', 2026, 16, '2026-12-26', '16 more books by Dec 31'],
  ['one book left on the last day', 2026, 1, '2026-12-31', '1 more book by Dec 31'],
  ['a past year that fell short', 2025, 8, '2026-01-01', 'Missed by 8 books'],
  ['a goal already met', 2026, 0, '2026-12-26', 'Goal reached'],
  ['a goal beaten', 2026, -3, '2026-06-01', 'Goal reached'],
  ['a year that has not started', 2027, 12, '2026-12-26', '1 book/month'],
])('%s', (_name, year, remaining, day, expected) => {
  expect(text(year, remaining, day)).toBe(expected);
});
