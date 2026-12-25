import { useCallback, useEffect, useRef, useState } from 'react';
import { api, authOpts, errorMessage } from '../api/client';
import { Sort, type Thread } from '../grpc/types';
import { fieldTimeToMs } from '../utils/format';
import { LOCAL_SEARCH, drainPending, scanPageCoverage, threadMatchesKeyword } from '../utils/search';
import { useGuest, useToken } from './queries';

/** paused = a batch of matches is shown; scroll to bottom to scan more. */
export type LocalSearchStatus = 'idle' | 'scanning' | 'paused' | 'done' | 'limit' | 'error';

export interface LocalSearchState {
  status: LocalSearchStatus;
  matches: Thread[];
  scanned: number;
  /** Oldest lastReplyAt seen so far (ms), i.e. how far back coverage reaches. */
  oldestMs: number | null;
  error: string | null;
  /** More matches may exist (pending hits or unscanned coverage). */
  hasMore: boolean;
  /** Scan/reveal the next batch of matches. No-op while scanning/finished. */
  loadMore: () => void;
}

const IDLE: Omit<LocalSearchState, 'loadMore'> = {
  status: 'idle',
  matches: [],
  scanned: 0,
  oldestMs: null,
  error: null,
  hasMore: false,
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
  });

interface Session {
  keyword: string;
  token: string | null;
  guest: boolean;
  seen: Set<string>;
  shown: Thread[];
  /** Hits already found but held back until the next batch. */
  pending: Thread[];
  scanned: number;
  oldestMs: number | null;
  cursor: string;
  pages: number;
  /** Scan source exhausted: 'done' = no more threads, 'limit' = budget hit. */
  finished: 'done' | 'limit' | null;
  scanning: boolean;
  /** Batch target interrupted by suspension, to resume on refocus. */
  interruptedTarget: number | null;
  currentTarget: number;
  controller: AbortController | null;
}

/**
 * Batched local keyword search: pages through GetLatestThreads (newest
 * first) matching title/preview/content on-device, pausing after every
 * LOCAL_SEARCH.batchSize matches until loadMore() is called (list bottom).
 * Changing keyword or deactivating aborts and discards the session;
 * `suspended` (screen blurred) aborts the in-flight scan but keeps the
 * session, resuming the interrupted batch on refocus.
 */
export function useLocalSearch(keyword: string, active: boolean, suspended = false): LocalSearchState {
  const token = useToken();
  const guest = useGuest();
  const [state, setState] = useState<Omit<LocalSearchState, 'loadMore'>>(IDLE);
  const sessionRef = useRef<Session | null>(null);
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;

  const publish = useCallback((s: Session, status: LocalSearchStatus, error: string | null = null) => {
    if (sessionRef.current !== s) return;
    setState({
      status,
      matches: [...s.shown],
      scanned: s.scanned,
      oldestMs: s.oldestMs,
      error,
      hasMore: s.pending.length > 0 || !s.finished,
    });
  }, []);

  const scanBatch = useCallback(
    async (s: Session, target: number) => {
      if (s.scanning || sessionRef.current !== s) return;
      // Reveal held-back hits first; only scan if the batch is still short.
      const drained = drainPending(s.pending, s.shown.length, target);
      s.shown.push(...drained.revealed);
      s.pending = drained.rest;
      if (s.shown.length >= target) {
        publish(s, 'paused');
        return;
      }
      if (s.finished) {
        publish(s, s.finished);
        return;
      }
      const maxPages = s.guest ? LOCAL_SEARCH.guestMaxPages : LOCAL_SEARCH.authMaxPages;
      const interval = s.guest ? LOCAL_SEARCH.guestIntervalMs : LOCAL_SEARCH.authIntervalMs;
      const controller = new AbortController();
      s.controller = controller;
      s.scanning = true;
      s.currentTarget = target;
      s.interruptedTarget = null;
      publish(s, 'scanning');
      try {
        while (s.shown.length < target && s.pages < maxPages) {
          if (controller.signal.aborted || sessionRef.current !== s) return;
          const res = await api.getLatestThreads(
            { last: s.cursor, size: LOCAL_SEARCH.pageSize, sort: Sort.DESC },
            authOpts(s.token, controller.signal),
          );
          if (controller.signal.aborted || sessionRef.current !== s) return;
          s.pages++;
          const threads = res.threads ?? [];
          if (threads.length === 0) {
            s.finished = 'done';
            break;
          }
          let fresh = 0;
          for (const t of threads) {
            const id = t.model?.id;
            if (id && s.seen.has(id)) continue;
            if (id) s.seen.add(id);
            fresh++;
            // Pinned threads prepended to page 1 can still match, but they
            // are outside the chronological scan: don't count them.
            if (!t.isTop) s.scanned++;
            if (threadMatchesKeyword(t, s.keyword)) s.pending.push(t);
          }
          const coverage = scanPageCoverage(threads, fieldTimeToMs);
          if (coverage.oldestMs !== null && (s.oldestMs === null || coverage.oldestMs < s.oldestMs)) {
            s.oldestMs = coverage.oldestMs;
          }
          const lastCursor = coverage.cursor;
          const exhausted =
            threads.length < LOCAL_SEARCH.pageSize || !lastCursor || lastCursor === '0' || lastCursor === s.cursor || fresh === 0;
          if (exhausted) s.finished = 'done';
          else s.cursor = lastCursor;
          const batch = drainPending(s.pending, s.shown.length, target);
          s.shown.push(...batch.revealed);
          s.pending = batch.rest;
          publish(s, 'scanning');
          if (s.finished || s.shown.length >= target) break;
          await sleep(interval, controller.signal);
        }
        if (!s.finished && s.pages >= maxPages) s.finished = 'limit';
        // Paused when a full batch is shown or held-back hits remain;
        // done/limit only once every found hit has been revealed.
        publish(s, s.pending.length > 0 || !s.finished ? 'paused' : s.finished);
      } catch (e) {
        if (controller.signal.aborted || sessionRef.current !== s) return;
        publish(s, 'error', errorMessage(e));
      } finally {
        // A resumed batch may already be running; only clear our own flags.
        if (s.controller === controller) {
          s.scanning = false;
          s.controller = null;
        }
      }
    },
    [publish],
  );

  const loadMore = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.scanning || suspendedRef.current) return;
    if (s.finished && s.pending.length === 0) return;
    void scanBatch(s, s.shown.length + LOCAL_SEARCH.batchSize);
  }, [scanBatch]);

  useEffect(() => {
    if (!active || !keyword || (!token && !guest)) {
      sessionRef.current?.controller?.abort();
      sessionRef.current = null;
      setState(IDLE);
      return;
    }
    const s: Session = {
      keyword,
      token,
      guest,
      seen: new Set(),
      shown: [],
      pending: [],
      scanned: 0,
      oldestMs: null,
      cursor: '0',
      pages: 0,
      finished: null,
      scanning: false,
      interruptedTarget: null,
      currentTarget: LOCAL_SEARCH.batchSize,
      controller: null,
    };
    sessionRef.current = s;
    if (!suspendedRef.current) void scanBatch(s, LOCAL_SEARCH.batchSize);
    else s.interruptedTarget = LOCAL_SEARCH.batchSize;
    return () => {
      s.controller?.abort();
      if (sessionRef.current === s) sessionRef.current = null;
    };
  }, [keyword, active, token, guest, scanBatch]);

  useEffect(() => {
    const s = sessionRef.current;
    if (!s) return;
    if (suspended) {
      if (s.scanning) {
        // Remember the batch we were filling so refocus resumes it.
        s.interruptedTarget = s.currentTarget;
        s.controller?.abort();
        s.scanning = false;
        publish(s, 'paused');
      }
    } else if (s.interruptedTarget !== null && !s.scanning) {
      const target = s.interruptedTarget;
      s.interruptedTarget = null;
      void scanBatch(s, target);
    }
  }, [suspended, publish, scanBatch]);

  return { ...state, loadMore };
}
