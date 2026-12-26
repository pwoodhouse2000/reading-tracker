import { render, screen } from '@testing-library/react';
import { ReadingGoalCard } from '@/components/stats/reading-goal-card';

jest.mock('@/components/auth/auth-provider', () => ({ useAuth: () => ({ isAuthenticated: false }) }));

const progress = {
  year: 2026,
  target: 50,
  current: 34,
  percentage: 68,
  onTrack: false,
  projectedTotal: 34,
  booksRemaining: 16,
  daysRemaining: 6,
  booksNeededPerMonth: null,
};

test('late in the year the card says how many books are left', async () => {
  (global.fetch as jest.Mock).mockImplementation(async (url: string) => ({
    ok: true,
    json: async () =>
      url.startsWith('/api/goals') ? { goal: { year: 2026, targetBooks: 50 }, progress } : { velocity: null },
  }));
  render(<ReadingGoalCard />);
  expect(await screen.findByText('To reach goal: 16 more books by Dec 31')).toBeInTheDocument();
  expect(screen.queryByText(/0\/month/)).not.toBeInTheDocument();
});
