import { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import type { Thread, ThreadsResponse } from '../grpc/types';
import { ThreadRow } from '../components/ThreadRow';
import { isExcludedFromTimeline } from '../lib/fold';
import { useCategories, useDisplayPrefs } from '../lib/hooks';
import { IconX } from '../lib/icons';

const PAGE = 20;

export interface BoardFilter {
  categoryId?: string;
  tagId?: string;
  label?: string;
}

interface Props {
  token: string;
  kind: 'timeline' | 'trend';
  selected: string | null;
  onSelect: (id: string, floor?: string) => void;
  filter?: BoardFilter | null;
  onClearFilter?: () => void;
  onCategoryChange?: (categoryId: string) => void;
  onOpenTag?: (tagId: string, label?: string) => void;
}

export default function TimelinePage({ token, kind, selected, onSelect, filter, onClearFilter, onCategoryChange, onOpenTag }: Props) {
  const [categoryId, setCategoryId] = useState('');
  const prefs = useDisplayPrefs(token);
  const cats = useCategories(token);
  const activeCategory = filter?.categoryId ?? (filter?.tagId ? '' : categoryId);
  const tagFilter = filter?.tagId;

  const q = useInfiniteQuery({
    queryKey: ['threads', kind, activeCategory, tagFilter ?? '', token],
    queryFn: ({ pageParam }) => {
      const req = {
        size: PAGE,
        last: pageParam as string,
        categoryId: activeCategory || undefined,
        tagIds: tagFilter ? [tagFilter] : undefined,
      };
      return kind === 'trend'
        ? api.getHottestThreads(req, authOpts(token))
        : api.getLatestThreads(req, authOpts(token));
    },
    initialPageParam: '0',
    getNextPageParam: (last: ThreadsResponse, allPages: ThreadsResponse[]) => {
      const arr = last.threads ?? [];
      if (arr.length < PAGE) return undefined;
      if (kind === 'trend') {
        const seen = new Set<string>();
        for (const page of allPages.slice(0, -1)) {
          for (const t of page.threads ?? []) if (t.model?.id) seen.add(t.model.id);
        }
        if (arr.every((t) => t.model?.id && seen.has(t.model.id))) return undefined;
        return String(allPages.reduce((n, p) => n + (p.threads?.length ?? 0), 0));
      }
      const cursor = arr[arr.length - 1]?.lastReplyAt;
      if (!cursor || cursor === '0') return undefined;
      const prev = allPages[allPages.length - 2]?.threads ?? [];
      if (prev.length && prev[prev.length - 1]?.lastReplyAt === cursor) return undefined;
      return cursor;
    },
  });

  const all = useMemo(() => {
    const seen = new Set<string>();
    const out: Thread[] = [];
    for (const page of q.data?.pages ?? []) {
      for (const t of page.threads ?? []) {
        const id = t.model?.id;
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        out.push(t);
      }
    }
    return out;
  }, [q.data]);
  const list: Thread[] = useMemo(() => {
    if (kind !== 'timeline' || !prefs) return all;
    return all.filter((t) => !isExcludedFromTimeline(t, prefs));
  }, [all, kind, prefs]);

  useEffect(() => {
    if (!selected && list.length) {
      const id = list[0].model?.id;
      if (id) onSelect(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  const listRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, isPending, fetchNextPage } = q;
  useEffect(() => {
    const el = listRef.current;
    if (!el || !hasNextPage || isFetchingNextPage || isPending) return;
    if (el.scrollHeight <= el.clientHeight + 40) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isPending, fetchNextPage, list.length]);

  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (q.hasNextPage && !q.isFetchingNextPage && el.scrollTop + el.clientHeight >= el.scrollHeight - 200) {
      q.fetchNextPage();
    }
  };

  return (
    <>
      <div className="page-head">
        <div className="page-title">{kind === 'trend' ? '热门' : '时间线'}</div>
        {filter && (filter.categoryId || filter.tagId) ? (
          <div className="filter-banner">
            <span>当前筛选：{filter.label || (filter.tagId ? `标签 #${filter.tagId}` : '分区')}</span>
            <button className="filter-clear" onClick={onClearFilter}><IconX size={13} /> 清除</button>
          </div>
        ) : null}
      </div>
      {kind === 'timeline' && !filter?.tagId && (
        <div className="chips">
          <button className={'chip' + (activeCategory === '' ? ' active' : '')} onClick={() => { if (filter) onCategoryChange?.(''); else setCategoryId(''); }}>全部</button>
          {(cats.data?.categories ?? []).map((c) => (
            <button
              key={c.model?.id}
              className={'chip' + (activeCategory === c.model?.id ? ' active' : '')}
              onClick={() => { if (filter) onCategoryChange?.(c.model?.id || ''); else setCategoryId(c.model?.id || ''); }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="list" ref={listRef} onScroll={onScroll}>
        {q.isPending && <div className="center">加载中…</div>}
        {q.isError && <div className="center">{errorMessage(q.error)}</div>}
        {!q.isPending && !q.isError && list.length === 0 && <div className="center">还没有帖子</div>}
        {list.map((t) => (
          <ThreadRow
            key={t.model?.id}
            t={t}
            active={selected === t.model?.id}
            prefs={prefs}
            onClick={() => onSelect(t.model?.id || '')}
            onTagClick={(tagId, label) => onOpenTag?.(tagId, label)}
          />
        ))}
        {q.isFetchingNextPage && <div className="center">加载更多…</div>}
        {!q.hasNextPage && list.length > 0 && <div className="center" style={{ padding: 16 }}>没有更多了</div>}
      </div>
    </>
  );
}
