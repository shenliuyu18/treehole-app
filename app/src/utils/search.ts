export interface ThreadJump {
  threadId: string;
  floor?: number;
}

const THREAD_HOSTS = new Set(['treehole.jovianix.com', 'treehole.space']);

function parseUrl(input: string): URL | null {
  let candidate = input;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    candidate = /^[^\s/]+\.[a-z]{2,}(?::\d+)?\//i.test(candidate) ? `https://${candidate}` : candidate;
  }
  try {
    return new URL(candidate, 'https://treehole.jovianix.com');
  } catch {
    return null;
  }
}

export function parseThreadJump(input: string): ThreadJump | null {
  const q = input.trim();
  if (!q) return null;

  const idMatch = /^#?(\d{1,6})$/.exec(q);
  if (idMatch) return { threadId: String(Number(idMatch[1])) };

  if (!/^https?:\/\//i.test(q) && !/^[^\s/]+\.[a-z]{2,}\//i.test(q) && !q.startsWith('/thread/')) return null;
  const url = parseUrl(q);
  if (!url || !THREAD_HOSTS.has(url.hostname)) return null;

  const pathMatch = /^\/thread\/(\d{1,20})$/.exec(url.pathname);
  if (!pathMatch) return null;
  const floorRaw = url.searchParams.get('floor');
  const floor = floorRaw && /^\d{1,20}$/.test(floorRaw) ? Number(floorRaw) : undefined;
  return {
    threadId: String(BigInt(pathMatch[1])),
    ...(floor !== undefined && Number.isSafeInteger(floor) ? { floor } : {}),
  };
}

/** Local keyword-search fallback (official SearchThreads is unavailable). */
export const LOCAL_SEARCH = {
  pageSize: 40,
  /** Logged-in scan budget: 25 pages x 40 = up to 1000 recent threads. */
  authMaxPages: 25,
  /** Guest budget is tighter: proxy rate limit is 60 req/min per IP. */
  guestMaxPages: 12,
  authIntervalMs: 250,
  guestIntervalMs: 400,
  maxMatches: 100,
} as const;

export interface SearchableThread {
  title?: string;
  content?: string;
  preview?: string;
}

/** Case-insensitive substring match over title + preview/content. */
export function threadMatchesKeyword(thread: SearchableThread, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  const hay = `${thread.title ?? ''}\n${thread.preview ?? ''}\n${thread.content ?? ''}`.toLowerCase();
  return hay.includes(kw);
}

/** Split text into segments flagging keyword hits, for highlight rendering. */
export function highlightSegments(text: string, keyword: string): { text: string; hit: boolean }[] {
  const kw = keyword.trim();
  if (!kw || !text) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const needle = kw.toLowerCase();
  const out: { text: string; hit: boolean }[] = [];
  let i = 0;
  for (;;) {
    const idx = lower.indexOf(needle, i);
    if (idx < 0) break;
    if (idx > i) out.push({ text: text.slice(i, idx), hit: false });
    out.push({ text: text.slice(idx, idx + needle.length), hit: true });
    i = idx + needle.length;
  }
  if (i < text.length) out.push({ text: text.slice(i), hit: false });
  return out.length ? out : [{ text, hit: false }];
}
