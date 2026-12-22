import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import type { Thread } from '../grpc/types';
import { ThreadRow } from '../components/ThreadRow';
import { useDisplayPrefs } from '../lib/hooks';
import { parseThreadJump, type ThreadJump } from '../lib/search';

export default function SearchPage({
  token,
  selected,
  onSelect,
  onOpenTag,
}: {
  token: string;
  selected: string | null;
  onSelect: (id: string, floor?: string) => void;
  onOpenTag?: (tagId: string, label: string) => void;
}) {
  const [input, setInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [jump, setJump] = useState<ThreadJump | null>(null);
  const prefs = useDisplayPrefs(token);

  const search = useQuery({
    queryKey: ['search', keyword, token],
    queryFn: () => api.searchThreads({ keyword, pageSize: 30 }, authOpts(token)),
    enabled: !!keyword,
  });

  const jumpQuery = useQuery({
    queryKey: ['search-jump', jump?.threadId, token],
    queryFn: () => api.getThread(jump!.threadId, { ...authOpts(token), shouldStatistic: false }),
    enabled: !!jump,
    retry: false,
  });

  const list: Thread[] = search.data?.threads ?? [];

  const submit = () => {
    const raw = input.trim();
    if (!raw) return;
    const parsed = parseThreadJump(raw);
    if (parsed) {
      setKeyword('');
      setJump(parsed);
    } else {
      setJump(null);
      setKeyword(raw);
    }
  };

  const clear = () => {
    setInput('');
    setKeyword('');
    setJump(null);
  };

  return (
    <>
      <div className="page-head"><div className="page-title">搜索</div></div>
      <div className="search-bar">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          placeholder="搜索关键词，或输入 #编号 / 帖子链接"
        />
        {input ? <button className="search-clear" onClick={clear}>清除</button> : null}
        <button onClick={submit}>搜索</button>
      </div>
      <div className="list">
        {!keyword && !jump && (
          <div className="center">
            输入关键词搜索帖子，或输入 <code>#编号</code>、纯数字、帖子链接直达
          </div>
        )}

        {jump && (
          <>
            {jumpQuery.isPending && <div className="center">加载中…</div>}
            {jumpQuery.isError && (
              <div className="center">
                没有找到 #{jump.threadId} 主题：{errorMessage(jumpQuery.error)}
              </div>
            )}
            {jumpQuery.data && (
              <div className="jump-card">
                <div className="jump-hint">直达主题 {jump.floor ? `· ${jump.floor} 楼` : ''}</div>
                <ThreadRow
                  t={jumpQuery.data}
                  active={selected === jump.threadId}
                  prefs={prefs}
                  onClick={() => onSelect(jump.threadId, jump.floor ? String(jump.floor) : undefined)}
                  onTagClick={(tagId, label) => onOpenTag?.(tagId, label)}
                />
              </div>
            )}
          </>
        )}

        {keyword && (
          <>
            {search.isFetching && <div className="center">搜索中…</div>}
            {search.isError && <div className="center">{errorMessage(search.error)}</div>}
            {!search.isFetching && !search.isError && list.length === 0 && <div className="center">没有找到相关帖子</div>}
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
          </>
        )}
      </div>
    </>
  );
}
