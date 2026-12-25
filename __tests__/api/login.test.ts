/**
 * @jest-environment node
 */
jest.mock('next/headers', () => {
  const cookieMock = { get: jest.fn(), set: jest.fn(), delete: jest.fn() };
  return { cookies: jest.fn().mockResolvedValue(cookieMock), _cookieMock: cookieMock };
});

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/auth/login/route';
import { clientAddress, LOCKOUT_MS, lockedFor, MAX_FAILURES, recordFailure } from '@/lib/login-limit';

const { _cookieMock: cookieMock } = jest.requireMock('next/headers') as {
  _cookieMock: { set: jest.Mock };
};

const attempt = (password: unknown, forwardedFor: string) =>
  POST(
    new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': forwardedFor },
      body: JSON.stringify({ password }),
    })
  );
const wrong = async (times: number, from: string) => {
  const statuses: number[] = [];
  for (let i = 0; i < times; i++) statuses.push((await attempt(`wrong-${i}`, from)).status);
  return statuses;
};

describe('login limit', () => {
  const originalEnv = process.env;
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, ADMIN_PASSWORD: 'right' };
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    warn.mockRestore();
    process.env = originalEnv;
  });

  it('blocks an address after five wrong passwords, even with the right one', async () => {
    expect(await wrong(5, '198.51.100.1')).toEqual([401, 401, 401, 401, 429]);
    const res = await attempt('right', '198.51.100.1');
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('Too many wrong passwords. Try again in 15 minutes.');
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(890);
    expect(cookieMock.set).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not affect other addresses', async () => {
    await wrong(6, '198.51.100.2');
    expect((await attempt('right', '198.51.100.3')).status).toBe(200);
    expect(cookieMock.set).toHaveBeenCalledTimes(1);
  });

  it('lets the address back in after 15 minutes, and retrying does not extend the wait', async () => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate'] });
    await wrong(5, '198.51.100.4');
    jest.advanceTimersByTime(LOCKOUT_MS - 1000);
    expect((await attempt('right', '198.51.100.4')).status).toBe(429);
    jest.advanceTimersByTime(1000);
    expect((await attempt('right', '198.51.100.4')).status).toBe(200);
  });

  it('starts the count again after a correct password', async () => {
    await wrong(4, '198.51.100.5');
    expect((await attempt('right', '198.51.100.5')).status).toBe(200);
    expect(await wrong(4, '198.51.100.5')).toEqual([401, 401, 401, 401]);
  });

  it('cannot be avoided by sending guesses at the same time', async () => {
    const res = await Promise.all(Array.from({ length: 40 }, (_, i) => attempt(`g${i}`, '198.51.100.6')));
    expect(res.filter((r) => r.status === 401)).toHaveLength(MAX_FAILURES - 1);
  });

  it('cannot be avoided by faking the forwarded address', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await attempt('no', `10.0.0.${i}, 198.51.100.7`)).status);
    expect(statuses.slice(4)).toEqual([429, 429]);
  });

  it.each([[undefined], [''], [123], [{ a: 1 }]])('rejects %p without counting it', async (password) => {
    for (let i = 0; i < 6; i++) expect((await attempt(password, '198.51.100.8')).status).toBe(400);
  });
});

describe('clientAddress', () => {
  it.each([
    ['203.0.113.9', '203.0.113.9'],
    ['1.2.3.4, 203.0.113.9', '203.0.113.9'],
    ['::ffff:203.0.113.9', '203.0.113.9'],
    ['2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2'],
    ['2001:0db8:0001:0002::1', '2001:db8:1:2'],
    ['2001:db8::1', '2001:db8:0:0'],
  ])('%s is counted as %s', (header, expected) => {
    expect(clientAddress(new Headers({ 'x-forwarded-for': header }))).toBe(expected);
  });
  it('handles a missing header', () => expect(clientAddress(new Headers())).toBe('unknown'));
});

it('forgets the oldest addresses rather than growing without limit', () => {
  const now = Date.now() + 10 * LOCKOUT_MS;
  for (let i = 0; i < 5; i++) recordFailure('first', now);
  for (let i = 0; i < 4999; i++) recordFailure(`a${i}`, now);
  expect(lockedFor('first', now)).toBeGreaterThan(0);
  recordFailure('one-more', now);
  expect(lockedFor('first', now)).toBe(0);
});
