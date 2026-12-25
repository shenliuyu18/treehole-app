import { useInfiniteQuery } from '@tanstack/react-query';
import { api, authOpts } from '../api/client';
import { LoadDirection, Sort, type Post } from '../grpc/types';
import { useGuest, useModeKey, useToken } from './queries';

export const POST_PAGE_SIZE = 15;

export interface PostPageParam {
  top: string;
  last: string;
  direction: number;
}

export interface UseThreadPostsOptions {
  sort?: number;
  onlyAuthor?: boolean;
  targetFloor?: string;
  /** Extra gate, e.g. wait for the saved reading position before first load. */
  enabled?: boolean;
}

function initialParam(targetFloor?: string): PostPageParam {
  const target = targetFloor && /^\d+$/.test(targetFloor) ? BigInt(targetFloor) : 0n;
  return {
    top: target > 7n ? String(target - 7n) : '0',
    last: '0',
    direction: LoadDirection.DOWN,
  };
}

export function useThreadPosts(threadId: string, opts: UseThreadPostsOptions = {}) {
  const token = useToken();
  const guest = useGuest();
  const mode = useModeKey();
  const sort = opts.sort ?? Sort.ASC;
  const onlyAuthor = !!opts.onlyAuthor;
  const targetFloor = opts.targetFloor ?? '';

  return useInfiniteQuery({
    queryKey: ['thread-posts', mode, threadId, sort, onlyAuthor, targetFloor],
    enabled: (!!token || guest) && !!threadId && opts.enabled !== false,
    initialPageParam: initialParam(targetFloor),
    queryFn: async ({ pageParam, signal }) => {
      const res = await api.getThreadPostsEx(
        {
          threadId,
          top: pageParam.top,
          last: pageParam.last,
          size: POST_PAGE_SIZE,
          sort,
          onlyAuthor,
          direction: pageParam.direction,
        },
        authOpts(token, signal),
      );
      let items = res.posts ?? [];
      if (pageParam.direction === LoadDirection.UP) {
        const top = BigInt(pageParam.top || '0');
        items = items
          .filter((p) => BigInt(p.floor || '0') < top)
          .sort((a, b) => Number(BigInt(a.floor || '0') - BigInt(b.floor || '0')));
      }
      const nextCursor = items.length > 0 ? items[items.length - 1].floor ?? '0' : '0';
      return { items, nextCursor };
    },
    getPreviousPageParam: (firstPage, allPages) => {
      if (sort !== Sort.ASC || onlyAuthor) return undefined;
      const firstFloor = firstPage.items[0]?.floor;
      if (!firstFloor || BigInt(firstFloor) <= 1n) return undefined;
      const lastFloor = allPages[allPages.length - 1]?.items.at(-1)?.floor ?? firstFloor;
      return { top: firstFloor, last: lastFloor, direction: LoadDirection.UP } satisfies PostPageParam;
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.items.length === 0) return undefined;
      if (sort === Sort.POPULAR) return undefined;
      if (lastPage.nextCursor === '0') return undefined;
      const prev = allPages[allPages.length - 2];
      if (prev && prev.nextCursor === lastPage.nextCursor) return undefined;
      const firstFloor = allPages[0]?.items[0]?.floor ?? '0';
      return { top: firstFloor, last: lastPage.nextCursor, direction: LoadDirection.DOWN } satisfies PostPageParam;
    },
  });
}

export function flattenPostPages(pages: { items: Post[] }[] | undefined, sort: number): Post[] {
  if (!pages) return [];
  const seen = new Set<string>();
  const out: Post[] = [];
  for (const page of pages) {
    for (const post of page.items) {
      const id = post.model?.id;
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      out.push(post);
    }
  }
  if (sort === Sort.POPULAR) return out;
  return out.sort((a, b) => {
    const diff = BigInt(a.floor || '0') - BigInt(b.floor || '0');
    const sign = diff > 0n ? 1 : diff < 0n ? -1 : 0;
    return sort === Sort.DESC ? -sign : sign;
  });
}
