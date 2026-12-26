const BASE = 'http://return-path.invalid';

/**
 * Where to go after signing in. The address comes from the login link, so only
 * a page on this site is accepted; anything else goes to the home page.
 */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value?.startsWith('/')) return '/';
  try {
    // Parsed the way a browser would, so "/\\site" and "/<tab>/site" are caught.
    const url = new URL(value, BASE);
    const path = url.pathname + url.search + url.hash;
    // "/.//site" stays on this origin but would read as another site as a path.
    return url.origin === BASE && !path.startsWith('//') ? path : '/';
  } catch {
    return '/';
  }
}
