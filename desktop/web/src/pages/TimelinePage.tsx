import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import type { Thread, ThreadsResponse } from '../grpc/types';
import { ThreadRow } from '../components/ThreadRow';

const PAGE = 20;

interface Props {
  token: string;
  kind: 'timeline' | 'trend';
  selected: string | null;
  onSelect: (id: string) => void;
}

export default function TimelinePage({ token, kind, selected, onSelect }: Props) {
  const [categoryId, setCategoryId] = useState('');

  const cats = useQuery({ queryKey: ['cats', token], queryFn: () => api.getAllCategories(authOpts(token)) });

  const q = useInfiniteQuery({
    queryKey: ['threads', kind, categoryId, token],
    queryFn: ({ pageParam }) =>
      kind === 'trend'
        ? api.getHottestThreads({ size: PAGE, last: pageParam as string | undefined, categoryId: categoryId || undefined }, authOpts(token))
        : api.getLatestThreads({ size: PAGE, last: pageParam as string | undefined, categoryId: categoryId || undefined }, authOpts(token)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: ThreadsResponse) => {
      const arr = last.threads ?? [];
      return arr.length >= PAGE ? arr[arr.length - 1].model?.id : undefined;
    },
  });

  const list: Thread[] = (q.data?.pages ?? []).flatMap((p: ThreadsResponse) => p.threads ?? []);

  useEffect(() => {
    if (!selected && list.length) {
      const id = list[0].model?.id;
      if (id) onSelect(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (q.hasNextPage && !q.isFetchingNextPage && el.scrollTop + el.clientHeight >= el.scrollHeight - 200) {
      q.fetchNextPage();
    }
  };

  return (
    <>
      <div className="page-head"><div className="page-title">{kind === 'trend' ? '热门' : '时间线'}</div></div>
      {kind === 'timeline' && (
        <div className="chips">
          <button className={'chip' + (categoryId === '' ? ' active' : '')} onClick={() => setCategoryId('')}>全部</button>
          {(cats.data?.categories ?? []).map((c) => (
            <button key={c.model?.id} className={'chip' + (categoryId === c.model?.id ? ' active' : '')} onClick={() => setCategoryId(c.model?.id || '')}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="list" onScroll={onScroll}>
        {q.isPending && <div className="center">加载中…</div>}
        {q.isError && <div className="center">{errorMessage(q.error)}</div>}
        {!q.isPending && !q.isError && list.length === 0 && <div className="center">还没有帖子</div>}
        {list.map((t) => (
          <ThreadRow key={t.model?.id} t={t} active={selected === t.model?.id} onClick={() => onSelect(t.model?.id || '')} />
        ))}
        {q.isFetchingNextPage && <div className="center">加载更多…</div>}
        {!q.hasNextPage && list.length > 0 && <div className="center" style={{ padding: 16 }}>没有更多了</div>}
      </div>
    </>
  );
}
