import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorMessage } from '../api/client';
import type { Thread } from '../grpc/types';
import { ThreadRow } from '../components/ThreadRow';

export default function SearchPage({ token, selected, onSelect }: { token: string; selected: string | null; onSelect: (id: string) => void }) {
  const [input, setInput] = useState('');
  const [keyword, setKeyword] = useState('');

  const q = useQuery({
    queryKey: ['search', keyword, token],
    queryFn: () => api.searchThreads({ keyword, pageSize: 30 }, { token }),
    enabled: !!keyword,
  });
  const list: Thread[] = q.data?.threads ?? [];

  const doSearch = () => setKeyword(input.trim());

  return (
    <>
      <div className="page-head"><div className="page-title">搜索</div></div>
      <div className="search-bar">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') doSearch(); }}
          placeholder="搜索帖子关键词…"
        />
        <button onClick={doSearch}>搜索</button>
      </div>
      <div className="list">
        {!keyword && <div className="center">输入关键词搜索帖子</div>}
        {q.isFetching && <div className="center">搜索中…</div>}
        {q.isError && <div className="center">{errorMessage(q.error)}</div>}
        {keyword && !q.isFetching && !q.isError && list.length === 0 && <div className="center">没有找到相关帖子</div>}
        {list.map((t) => (
          <ThreadRow key={t.model?.id} t={t} active={selected === t.model?.id} onClick={() => onSelect(t.model?.id || '')} />
        ))}
      </div>
    </>
  );
}
