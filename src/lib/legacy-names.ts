// Mavix was renamed to Mafix on 13 December 2026. Browser storage written
// before that still uses the old "mavix" names. These helpers move it to the
// new names once, so nobody loses a setting, the chosen workspace, test mode
// or a running Google/Meta connection. Safe to remove after June 2027, when
// every old cookie has expired.

export type CookieMove = { from: string; to: string; maxAge?: number; httpOnly: boolean };

// Cookies the server reads. Attributes match where each cookie is written.
const COOKIES: CookieMove[] = [
  { from: "mavix-theme", to: "mafix-theme", maxAge: 31536000, httpOnly: false },
  { from: "mavix-sidebar", to: "mafix-sidebar", maxAge: 31536000, httpOnly: false },
  { from: "mavix-workspace", to: "mafix-workspace", maxAge: 86400 * 30, httpOnly: true },
  { from: "mavix-local-demo", to: "mafix-local-demo", httpOnly: false },
];
const OAUTH_PREFIX = "mavix_oauth_";

/** Old cookies in this request that have no new counterpart yet. */
export function cookieMoves(names: string[]): CookieMove[] {
  const present = new Set(names);
  const moves = COOKIES.filter((c) => present.has(c.from) && !present.has(c.to));
  for (const name of names) {
    if (!name.startsWith(OAUTH_PREFIX)) continue;
    const to = "mafix_oauth_" + name.slice(OAUTH_PREFIX.length);
    if (!present.has(to)) moves.push({ from: name, to, maxAge: 600, httpOnly: true });
  }
  return moves;
}

/** New name for an old localStorage/sessionStorage key, or null. */
export function storageKeyFor(key: string): string | null {
  if (!/^mavix[.-]/.test(key)) return null;
  // The calendar keeps one key per calendar source, ending in ".mavix".
  return "mafix" + key.slice(5).replace(/\.mavix$/, ".mafix");
}

/** Moves old keys in one Storage to the new names (keeps a newer value). */
export function moveStorage(storage: Storage) {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key) keys.push(key);
  }
  for (const key of keys) {
    const to = storageKeyFor(key);
    if (!to) continue;
    const value = storage.getItem(key);
    if (value !== null && storage.getItem(to) === null) storage.setItem(to, value);
    storage.removeItem(key);
  }
}

/** Runs once per page load in the browser, before components read storage. */
export function moveBrowserStorage() {
  if (typeof window === "undefined") return;
  try {
    moveStorage(window.localStorage);
    moveStorage(window.sessionStorage);
  } catch {
    /* storage unavailable (private mode): nothing to move */
  }
}
