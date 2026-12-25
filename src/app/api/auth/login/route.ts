import { NextRequest, NextResponse } from 'next/server';
import { verifyPassword, setAuthCookie } from '@/lib/auth';
import { clearFailures, clientAddress, lockedFor, recordFailure } from '@/lib/login-limit';

function tooManyAttempts(waitMs: number) {
  const minutes = Math.ceil(waitMs / 60000);
  return NextResponse.json(
    {
      error: `Too many wrong passwords. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
    },
    { status: 429, headers: { 'Retry-After': String(Math.ceil(waitMs / 1000)) } }
  );
}

export async function POST(request: NextRequest) {
  try {
    const { password } = await request.json();

    if (!password || typeof password !== 'string') {
      return NextResponse.json(
        { error: 'Password is required' },
        { status: 400 }
      );
    }

    // Nothing is awaited between checking the limit and counting a failure, so
    // sending many guesses at once cannot get past it.
    const address = clientAddress(request.headers);
    const wait = lockedFor(address);
    if (wait > 0) return tooManyAttempts(wait);

    if (!verifyPassword(password)) {
      recordFailure(address);
      const nowLocked = lockedFor(address);
      if (nowLocked > 0) {
        console.warn('Login locked for one address after repeated wrong passwords');
        return tooManyAttempts(nowLocked);
      }
      return NextResponse.json(
        { error: 'Invalid password' },
        { status: 401 }
      );
    }

    clearFailures(address);
    await setAuthCookie();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'Login failed' },
      { status: 500 }
    );
  }
}
