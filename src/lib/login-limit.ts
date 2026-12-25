/**
 * Slows down password guessing: after too many wrong passwords from one
 * address, that address has to wait before trying again.
 *
 * Counts live in memory, so the limit is only exact while the service runs as
 * a single instance (see --max-instances in cloudbuild.yaml).
 *
 * The limit is per address on purpose. A site-wide one would let anybody lock
 * the owner out just by getting the password wrong.
 */
export const MAX_FAILURES = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_TRACKED = 5000;

const failures = new Map<string, { count: number; expiresAt: number }>();

/** Expands an IPv6 address enough to keep its /64, which is one customer. */
function ipv6Network(address: string): string {
  const [head, tail] = address.toLowerCase().split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const zeros = address.includes('::') ? Math.max(0, 8 - start.length - end.length) : 0;
  return [...start, ...Array(zeros).fill('0'), ...end]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}

/**
 * The address a request came from. Cloud Run adds the real one to the end of
 * X-Forwarded-For; anything before it was sent by the caller and can be faked.
 */
export function clientAddress(headers: Headers): string {
  const address = headers.get('x-forwarded-for')?.split(',').pop()?.trim();
  if (!address) return 'unknown';
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1];
  return address.includes(':') ? ipv6Network(address) : address;
}

/** Milliseconds until this address may try again, or 0 if it may try now. */
export function lockedFor(address: string, now = Date.now()): number {
  const entry = failures.get(address);
  if (!entry) return 0;
  if (entry.expiresAt <= now) {
    failures.delete(address);
    return 0;
  }
  return entry.count >= MAX_FAILURES ? entry.expiresAt - now : 0;
}

export function recordFailure(address: string, now = Date.now()): void {
  const entry = failures.get(address);
  const count = entry && entry.expiresAt > now ? entry.count + 1 : 1;
  // Re-inserting keeps the map ordered from oldest to newest failure.
  failures.delete(address);
  failures.set(address, { count, expiresAt: now + LOCKOUT_MS });

  for (const [key, { expiresAt }] of failures) {
    if (expiresAt > now && failures.size <= MAX_TRACKED) break;
    failures.delete(key);
  }
}

export function clearFailures(address: string): void {
  failures.delete(address);
}
