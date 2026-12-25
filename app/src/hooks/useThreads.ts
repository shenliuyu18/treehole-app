import { useInfiniteQuery } from '@tanstack/react-query';
import { api, authOpts } from '../api/client';
import { Sort, type Thread, type ThreadsResponse } from '../grpc/types';
import { useGuest, useModeKey, useToken } from './queries';

export type ThreadFeedKind = 'latest' | 'hottest' | 'user' | 'participate' | 'favorites';

// Backend caps thread lists at 10 per page regardless of requested size;
// asking for more made short-page checks (hottest feed) stop after page 1.
export const FEED_PAGE_SIZE = 10;

export interface ThreadFeedOptions {
  categoryId?: string;
  tagId?: string;
  enabled?: boolean;
}

async function fetchFeedPage(
  kind: ThreadFeedKind,
  token: string | null,
  opts: ThreadFeedOptions,
  pageParam: string,
  signal?: AbortSignal,
): Promise<ThreadsResponse> {
  const callOpts = authOpts(token, signal);
  if (kind === 'hottest') {
    return api.getHottestThreads({ last: pageParam, size: FEED_PAGE_SIZE }, callOpts);
  }
  const req = {
    last: pageParam,
    size: FEED_PAGE_SIZE,
    sort: Sort.DESC,
    ...(opts.categoryId ? { categoryId: opts.categoryId } : {}),
    ...(opts.tagId ? { tagIds: [opts.tagId] } : {}),
  };
  if (kind === 'user') return api.getUserThreads(req, callOpts);
  if (kind === 'participate') return api.getUserParticipateThreads(req, callOpts);
  if (kind === 'favorites') return api.getUserFavThreads(req, callOpts);
  return api.getLatestThreads(req, callOpts);
}

export function useThreadFeed(kind: ThreadFeedKind, opts: ThreadFeedOptions = {}) {
  const token = useToken();
  const guest = useGuest();
  const mode = useModeKey();
  // Guests may only read the public latest/hottest feeds; user-scoped kinds
  // (my threads / participated / favorites) stay token-only.
  const guestAllowed = kind === 'latest' || kind === 'hottest';
  return useInfiniteQuery({
    queryKey: ['feed', mode, kind, opts.categoryId ?? '', opts.tagId ?? ''],
    enabled: (!!token || (guest && guestAllowed)) && (opts.enabled ?? true),
    initialPageParam: '0',
    queryFn: async ({ pageParam, signal }) => {
      const res = await fetchFeedPage(kind, token, opts, pageParam, signal);
      return res.threads ?? [];
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length === 0) return undefined;
      if (kind === 'hottest') {
        if (lastPage.length < FEED_PAGE_SIZE) return undefined;
        const seen = new Set<string>();
        for (const page of allPages.slice(0, -1)) {
          for (const t of page) if (t.model?.id) seen.add(t.model.id);
        }
        const allSeen = lastPage.every((t) => t.model?.id && seen.has(t.model.id));
        if (allSeen) return undefined;
        const total = allPages.reduce((sum, page) => sum + page.length, 0);
        return String(total);
      }
      const last = lastPage[lastPage.length - 1];
      const cursor = last?.lastReplyAt ?? '0';
      if (!cursor || cursor === '0') return undefined;
      const prevPage = allPages[allPages.length - 2];
      if (prevPage && prevPage[prevPage.length - 1]?.lastReplyAt === cursor) return undefined;
      return cursor;
    },
  });
}

export function flattenPages(pages: Thread[][] | undefined): Thread[] {
  if (!pages) return [];
  const out: Thread[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    for (const t of page) {
      const id = t.model?.id;
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      out.push(t);
    }
  }
  return out;
}
