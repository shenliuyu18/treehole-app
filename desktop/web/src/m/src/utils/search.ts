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
  /**
   * Backend caps GetLatestThreads at 10 threads per page no matter what
   * size is requested (verified live: size=40 and size=20 both return 10,
   * size=5 returns 5). Requesting more made the first page look like a
   * short final page, so the scan stopped after 10 threads.
   */
  pageSize: 10,
  /** Logged-in scan budget: 100 pages x 10 = up to 1000 recent threads. */
  authMaxPages: 100,
  /** Guest budget: 48 pages x 10 = 480 threads; proxy limit is 60 req/min. */
  guestMaxPages: 48,
  authIntervalMs: 100,
  guestIntervalMs: 400,
  /** Matches revealed per batch; scanning pauses until the list bottom. */
  batchSize: 20,
} as const;

/**
 * Move hits from the pending queue into view until `target` are shown.
 * A scanned page can overshoot the batch (10 threads/page); the surplus
 * stays pending and is revealed by the next batch without rescanning.
 */
export function drainPending<T>(pending: T[], shown: number, target: number): { revealed: T[]; rest: T[] } {
  const take = Math.max(0, Math.min(pending.length, target - shown));
  return { revealed: pending.slice(0, take), rest: pending.slice(take) };
}

export interface ScanPageThread {
  isTop?: boolean;
  lastReplyAt?: string;
}

/**
 * Coverage stats for one scanned page. The first page prepends pinned
 * (isTop) threads whose lastReplyAt can be years old; they are not part of
 * the chronological scan, so they must not count toward scanned/oldest or
 * the coverage label shows e.g. "至 2021-12-04" after one page.
 */
export function scanPageCoverage(
  threads: ScanPageThread[],
  toMs: (value?: string | null) => number,
): { cursor: string; oldestMs: number | null; countable: number } {
  let oldestMs: number | null = null;
  let countable = 0;
  let cursor = '0';
  for (const t of threads) {
    if (t.isTop) continue;
    countable++;
    const ms = toMs(t.lastReplyAt);
    if (ms && (oldestMs === null || ms < oldestMs)) oldestMs = ms;
    if (t.lastReplyAt) cursor = t.lastReplyAt;
  }
  if (cursor === '0') cursor = threads[threads.length - 1]?.lastReplyAt ?? '0';
  return { cursor, oldestMs, countable };
}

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
