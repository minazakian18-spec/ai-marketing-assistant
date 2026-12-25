// Answers of the API that this tab already has. Going back to a page shows
// them at once while the page asks for fresh ones.
//
// - Only in the memory of this tab: nothing is written to the disk, and a
//   reload, signing out or switching workspace starts empty.
// - Belongs to one person in one workspace. The proxy marks every answer with
//   OWNER_HEADER; an answer for someone else empties everything and reloads.
// - Never replaces a question to the server: `apiFetch` always asks, except
//   once for an answer that `warm` fetched moments ago for the page being opened.

export const OWNER_HEADER = "x-mafix-owner";
/** Which owner used this browser last; other tabs notice a change. */
const OWNER_KEY = "mafix:owner";
/** The session ended (401) or access was withdrawn (403): workspace-provider.tsx shows it. */
export const ACCESS_EVENT = "mafix:access";
/** A warmed answer is used for the page that opens right after it. */
const WARM_MS = 15_000;
/** Older than this: ask first, so nobody works with numbers from this morning. */
const KEEP_MS = 30 * 60_000;
const MAX = 80;

type Entry = { at: number; data: unknown; old?: boolean };
let owner: string | null = null;
let round = 0;
const known = new Map<string, Entry>();
const warmed = new Map<string, { at: number; answer: Promise<Response | null> }>();

/** Forget everything (signed out, other workspace, access withdrawn). */
export function clearApiCache() {
  round++;
  known.clear();
  warmed.clear();
}

/** The last answer for this address, or undefined. */
export function lastAnswer<T>(url: string): T | undefined {
  const e = known.get(url);
  if (!e) return undefined;
  if (Date.now() - e.at > KEEP_MS) {
    known.delete(url);
    return undefined;
  }
  return e.data as T;
}

/** Drop the answers of these addresses (everything that starts with one of them). */
export function forgetAnswers(...starts: string[]) {
  round++;
  for (const map of [known, warmed]) for (const url of [...map.keys()]) if (starts.some((s) => url.startsWith(s))) map.delete(url);
}

/** Something else was saved that these can count along with: still shown, but asked again. */
function markOld(...starts: string[]) {
  round++;
  for (const url of [...warmed.keys()]) if (starts.some((s) => url.startsWith(s))) warmed.delete(url);
  for (const [url, e] of known) if (starts.some((s) => url.startsWith(s))) e.old = true;
}
/** Younger than this and nothing saved since: no need to ask again. */
export function isFresh(url: string, ms: number) {
  const e = known.get(url);
  return !!e && !e.old && Date.now() - e.at < ms;
}

/** The page changed what it shows itself (a reply was sent): keep that. */
export function keepAnswer(url: string, data: unknown) {
  known.delete(url);
  known.set(url, { at: Date.now(), data });
  if (known.size > MAX) known.delete(known.keys().next().value!);
}

/** Is this answer for the person and workspace this tab was opened for? */
export function isMine(response: Response) {
  const who = response.headers.get(OWNER_HEADER);
  if (!who) return true;
  if (!owner) {
    owner = who;
    tellTabs(who);
  }
  if (who === owner) return true;
  clearApiCache();
  window.location.reload();
  return false;
}

async function ask(url: string, init?: RequestInit): Promise<Response> {
  const started = round;
  const response = await fetch(url, { cache: "no-store", ...init });
  if (!isMine(response)) return new Promise(() => {}); // the page reloads
  // Signed out elsewhere, blocked, or access withdrawn: keep nothing.
  if (response.status === 401 || (response.status === 403 && (await response.clone().json().catch(() => null))?.access)) {
    clearApiCache();
    window.dispatchEvent(new CustomEvent(ACCESS_EVENT, { detail: response.status }));
  } else if (!response.ok && response.status < 500 && response.status !== 429) known.delete(url);
  if (response.ok) {
    const data = await response.clone().json().catch(() => undefined);
    // Something was saved or cleared while this was on its way: do not keep it.
    if (data !== undefined && started === round) keepAnswer(url, data);
  }
  return response;
}

/** GET an address of our own API and remember the answer for the next visit. */
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const w = warmed.get(url);
  if (w) {
    warmed.delete(url);
    const answer = Date.now() - w.at < WARM_MS ? await w.answer : null;
    if (answer) return answer;
  }
  return ask(url, init);
}

/** Fetch ahead for a page someone is about to open. Harmless when unused. */
export function warm(urls: readonly string[]) {
  for (const url of urls) {
    const e = known.get(url);
    if (warmed.has(url) && Date.now() - warmed.get(url)!.at < WARM_MS) continue;
    if (e && Date.now() - e.at < WARM_MS) continue;
    warmed.set(url, { at: Date.now(), answer: ask(url).then((r) => (r.ok ? r : null), () => null) });
  }
}

// ---------- Writing ----------
// Everything that is saved through our API drops the answers it can change,
// so a page never shows the old version after saving.
const CHANGES: [RegExp, string[]][] = [
  [/^\/api\/(integrations|workspaces|team|billing|admin|automation)\b/, ["/api/"]],
  [/^\/api\/(generate|agent|research|brand|media)\b/, ["/api/ai-usage", "/api/agent", "/api/research", "/api/library", "/api/media"]],
];
export function changedBy(pathname: string): string[] {
  const own = "/api/" + (pathname.split("/")[2] || "");
  return [own, ...CHANGES.flatMap(([re, starts]) => (re.test(pathname) ? starts : []))];
}
/** These only ask or check; what they find is handled by the page itself. */
const ONLY_ASKS = new Set(["/api/calendar/sync", "/api/contacts/analyze"]);
let watching = false;
/** Once per tab: notices every save and every change of person. */
export function watchApi() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  const send = window.fetch;
  window.fetch = async (input, init) => {
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method === "GET" || method === "HEAD") return send(input, init);
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/") || ONLY_ASKS.has(url.pathname)) return send(input, init);
    // Before (nothing older may be kept while saving) and after.
    const drop = () => {
      forgetAnswers(...changedBy(url.pathname));
      markOld("/api/");
    };
    drop();
    try {
      return await send(input, init);
    } finally {
      drop();
    }
  };
  // Signed out, or another person or workspace, in another tab: start again.
  window.addEventListener("storage", (e) => {
    if (e.key !== OWNER_KEY || !owner || e.newValue === owner) return;
    clearApiCache();
    window.location.reload();
  });
}

/** Signing out or another workspace: empty this tab and tell the others. */
export function sessionChanged() {
  clearApiCache();
  try {
    // Older versions kept reviews here; never leave them for the next person.
    for (const k of Object.keys(window.sessionStorage)) if (k.startsWith("mafix.reviews.")) window.sessionStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
  tellTabs("");
}

function tellTabs(who: string) {
  try {
    if (window.localStorage.getItem(OWNER_KEY) !== who) window.localStorage.setItem(OWNER_KEY, who);
  } catch {
    /* storage blocked: the check on every answer still works */
  }
}

/**
 * The workspace, asked by a small script in the page itself (START_SCRIPT in
 * the app layout) before the app's own code has arrived.
 */
export const START_SCRIPT = `window.__mafixStart=fetch("/api/workspace?deel=tekst",{cache:"no-store"});window.__mafixStart.catch(function(){})`;
export function firstWorkspace(): Promise<Response> {
  const w = window as unknown as { __mafixStart?: Promise<Response> };
  const early = w.__mafixStart;
  delete w.__mafixStart;
  return early || fetch("/api/workspace?deel=tekst", { cache: "no-store" });
}
