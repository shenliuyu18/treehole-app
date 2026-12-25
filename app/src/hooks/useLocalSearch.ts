import { useEffect, useRef, useState } from 'react';
import { api, authOpts, errorMessage } from '../api/client';
import { Sort, type Thread } from '../grpc/types';
import { fieldTimeToMs } from '../utils/format';
import { LOCAL_SEARCH, scanPageCoverage, threadMatchesKeyword } from '../utils/search';
import { useGuest, useToken } from './queries';

export type LocalSearchStatus = 'idle' | 'scanning' | 'done' | 'limit' | 'error';

export interface LocalSearchState {
  status: LocalSearchStatus;
  matches: Thread[];
  scanned: number;
  /** Oldest lastReplyAt seen so far (ms), i.e. how far back coverage reaches. */
  oldestMs: number | null;
  error: string | null;
}

const IDLE: LocalSearchState = { status: 'idle', matches: [], scanned: 0, oldestMs: null, error: null };

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
  });

/**
 * Progressive local keyword search: pages through GetLatestThreads (newest
 * first) and matches title/preview/content on-device. Runs only while
 * `active` is true; changing keyword or deactivating aborts the scan.
 */
export function useLocalSearch(keyword: string, active: boolean): LocalSearchState {
  const token = useToken();
  const guest = useGuest();
  const [state, setState] = useState<LocalSearchState>(IDLE);
  const runRef = useRef(0);

  useEffect(() => {
    if (!active || !keyword || (!token && !guest)) {
      setState(IDLE);
      return;
    }
    const run = ++runRef.current;
    const controller = new AbortController();
    const maxPages = guest ? LOCAL_SEARCH.guestMaxPages : LOCAL_SEARCH.authMaxPages;
    const interval = guest ? LOCAL_SEARCH.guestIntervalMs : LOCAL_SEARCH.authIntervalMs;

    (async () => {
      const seen = new Set<string>();
      const matches: Thread[] = [];
      let scanned = 0;
      let oldestMs: number | null = null;
      let cursor = '0';
      setState({ status: 'scanning', matches: [], scanned: 0, oldestMs: null, error: null });
      try {
        for (let page = 0; page < maxPages; page++) {
          if (controller.signal.aborted || run !== runRef.current) return;
          const res = await api.getLatestThreads(
            { last: cursor, size: LOCAL_SEARCH.pageSize, sort: Sort.DESC },
            authOpts(token, controller.signal),
          );
          if (controller.signal.aborted || run !== runRef.current) return;
          const threads = res.threads ?? [];
          if (threads.length === 0) break;
          let fresh = 0;
          for (const t of threads) {
            const id = t.model?.id;
            if (id && seen.has(id)) continue;
            if (id) seen.add(id);
            fresh++;
            // Pinned threads prepended to page 1 can still match, but they
            // are outside the chronological scan: don't count them.
            if (!t.isTop) scanned++;
            if (matches.length < LOCAL_SEARCH.maxMatches && threadMatchesKeyword(t, keyword)) matches.push(t);
          }
          const coverage = scanPageCoverage(threads, fieldTimeToMs);
          if (coverage.oldestMs !== null && (oldestMs === null || coverage.oldestMs < oldestMs)) {
            oldestMs = coverage.oldestMs;
          }
          const lastCursor = coverage.cursor;
          const exhausted = threads.length < LOCAL_SEARCH.pageSize || !lastCursor || lastCursor === '0' || lastCursor === cursor || fresh === 0;
          const capped = matches.length >= LOCAL_SEARCH.maxMatches;
          setState({
            status: exhausted || capped ? 'done' : page === maxPages - 1 ? 'limit' : 'scanning',
            matches: [...matches],
            scanned,
            oldestMs,
            error: null,
          });
          if (exhausted || capped) return;
          cursor = lastCursor;
          await sleep(interval, controller.signal);
        }
      } catch (e) {
        if (controller.signal.aborted || run !== runRef.current) return;
        setState((s) => ({ ...s, status: 'error', error: errorMessage(e) }));
      }
    })();

    return () => controller.abort();
  }, [keyword, active, token, guest]);

  return state;
}
