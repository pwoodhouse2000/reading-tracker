export interface GoalPace {
  booksRemaining: number;
  /** Days left in the goal's year, counting today. 0 once the year is over. */
  daysRemaining: number;
  /** Null when less than a month is left, where a monthly rate means nothing. */
  booksNeededPerMonth: number | null;
}

const DAY = 24 * 60 * 60 * 1000;
const DAYS_PER_MONTH = 365 / 12;

/** What it takes to finish `booksRemaining` more books in `year`, from `today` (midnight UTC). */
export function goalPace(year: number, booksRemaining: number, today: Date): GoalPace {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const daysRemaining = Math.max(0, Math.round((end - Math.max(start, today.getTime())) / DAY));
  const remaining = Math.max(0, booksRemaining);

  let booksNeededPerMonth: number | null = null;
  if (remaining === 0) booksNeededPerMonth = 0;
  else if (daysRemaining > 31) {
    booksNeededPerMonth = Math.round((remaining / (daysRemaining / DAYS_PER_MONTH)) * 10) / 10;
  }
  return { booksRemaining: remaining, daysRemaining, booksNeededPerMonth };
}

export function describeGoalPace({ booksRemaining, daysRemaining, booksNeededPerMonth }: GoalPace): string {
  if (booksRemaining === 0) return 'Goal reached';
  const books = booksRemaining === 1 ? 'book' : 'books';
  if (daysRemaining === 0) return `Missed by ${booksRemaining} ${books}`;
  if (booksNeededPerMonth === null) return `${booksRemaining} more ${books} by Dec 31`;
  return `${booksNeededPerMonth} ${booksNeededPerMonth === 1 ? 'book' : 'books'}/month`;
}
