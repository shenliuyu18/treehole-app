import { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, authOpts, errorMessage, isAlreadyCheckedInError } from '../api/client';
import type { Identity, Post, Thread, ThreadsResponse, User } from '../grpc/types';
import { avatarColor, fmtTime, formatThreadId, initialOf, tsToMs } from '../lib/format';
import { useDisplayPrefs, useProfile } from '../lib/hooks';
import { ThreadRow } from '../components/ThreadRow';
import SettingsModal from './SettingsModal';
import RsaTool from './RsaTool';
import { useToast } from '../lib/toast';
import { ConfirmModal, type ConfirmSpec } from '../components/Confirm';

const PAGE_SIZE = 20;

function localDateKey(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type MyTab = 'threads' | 'participations' | 'favorites' | 'posts';

const MY_TABS: { key: MyTab; label: string }[] = [
  { key: 'threads', label: '发帖' },
  { key: 'participations', label: '参与' },
  { key: 'favorites', label: '收藏' },
  { key: 'posts', label: '回复' },
];

function MyThreadList({
  tab,
  token,
  onOpenThread,
}: {
  tab: Exclude<MyTab, 'posts'>;
  token: string;
  onOpenThread: (id: string, floor?: string) => void;
}) {
  const prefs = useDisplayPrefs(token);
  const q = useInfiniteQuery({
    queryKey: ['my', tab, token],
    initialPageParam: '0',
    queryFn: ({ pageParam }) => {
      const req = { size: PAGE_SIZE, last: pageParam };
      if (tab === 'participations') return api.getUserParticipateThreads(req, authOpts(token));
      if (tab === 'favorites') return api.getUserFavThreads(req, authOpts(token));
      return api.getUserThreads(req, authOpts(token));
    },
    getNextPageParam: (last: ThreadsResponse, allPages: ThreadsResponse[]) => {
      const arr = last.threads ?? [];
      if (arr.length < PAGE_SIZE) return undefined;
      const cursor = arr[arr.length - 1]?.lastReplyAt;
      if (!cursor || cursor === '0') return undefined;
      const prev = allPages[allPages.length - 2]?.threads ?? [];
      if (prev.length && prev[prev.length - 1]?.lastReplyAt === cursor) return undefined;
      return cursor;
    },
  });
  const list: Thread[] = useMemo(() => {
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

  const listRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, isPending, fetchNextPage } = q;
  useEffect(() => {
    const el = listRef.current;
    if (!el || !hasNextPage || isFetchingNextPage || isPending) return;
    if (el.scrollHeight <= el.clientHeight + 40) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isPending, fetchNextPage, list.length]);

  return (
    <div className="my-list" ref={listRef} onScroll={(e) => {
      const el = e.currentTarget;
      if (q.hasNextPage && !q.isFetchingNextPage && el.scrollTop + el.clientHeight >= el.scrollHeight - 160) q.fetchNextPage();
    }}>
      {q.isPending && <div className="center">加载中…</div>}
      {q.isError && <div className="center">{errorMessage(q.error)}</div>}
      {!q.isPending && !q.isError && list.length === 0 && <div className="center">这里还什么都没有</div>}
      {list.map((t) => (
        <ThreadRow key={t.model?.id} t={t} active={false} prefs={prefs} onClick={() => onOpenThread(t.model?.id || '')} />
      ))}
      {q.isFetchingNextPage && <div className="center">加载更多…</div>}
    </div>
  );
}

function MyPostsList({ token, onOpenThread }: { token: string; onOpenThread: (id: string, floor?: string) => void }) {
  const q = useInfiniteQuery({
    queryKey: ['my', 'posts', token],
    initialPageParam: '0',
    queryFn: ({ pageParam }) => api.getUserPosts({ last: pageParam, size: PAGE_SIZE }, authOpts(token)),
    getNextPageParam: (lastPage, _allPages, lastPageParam) => {
      const posts = lastPage.posts ?? [];
      if (posts.length < PAGE_SIZE) return undefined;
      return String(Number(lastPageParam) + posts.length);
    },
  });
  const posts: Post[] = useMemo(() => (q.data?.pages ?? []).flatMap((p) => p.posts ?? []), [q.data]);

  const listRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, isPending, fetchNextPage } = q;
  useEffect(() => {
    const el = listRef.current;
    if (!el || !hasNextPage || isFetchingNextPage || isPending) return;
    if (el.scrollHeight <= el.clientHeight + 40) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isPending, fetchNextPage, posts.length]);

  return (
    <div className="my-list" ref={listRef} onScroll={(e) => {
      const el = e.currentTarget;
      if (q.hasNextPage && !q.isFetchingNextPage && el.scrollTop + el.clientHeight >= el.scrollHeight - 160) q.fetchNextPage();
    }}>
      {q.isPending && <div className="center">加载中…</div>}
      {q.isError && <div className="center">{errorMessage(q.error)}</div>}
      {!q.isPending && !q.isError && posts.length === 0 && <div className="center">这里还什么都没有</div>}
      {posts.map((p) => (
        <div key={p.model?.id} className="card" onClick={() => p.threadId && onOpenThread(p.threadId, p.floor)}>
          <div className="meta-row">
            <span className="idbadge">{p.thread?.title || formatThreadId(p.threadId)}</span>
            <span className="time">{fmtTime(tsToMs(p.model?.createdAt))}</span>
          </div>
          <div className="preview" style={{ marginTop: 8 }}>{p.content || p.preview || ''}</div>
          <div className="foot">
            {p.floor ? <span className="tagbadge">{p.floor} 楼</span> : null}
            <div className="stats">
              <span className="stat">赞 {p.likeCount ?? 0}</span>
              <span className="stat">踩 {p.hateCount ?? 0}</span>
            </div>
          </div>
        </div>
      ))}
      {q.isFetchingNextPage && <div className="center">加载更多…</div>}
    </div>
  );
}

export default function ProfilePage({
  token,
  onOpenThread,
  onSignOut,
}: {
  token: string;
  onOpenThread: (id: string, floor?: string) => void;
  onSignOut: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const profile = useProfile(token);
  const stats = useQuery({ queryKey: ['userstats', token], queryFn: () => api.getUserStats(authOpts(token)) });
  const quota = useQuery({ queryKey: ['quota', token], queryFn: () => api.getCreateIdentityQuota(authOpts(token)) });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rsaOpen, setRsaOpen] = useState(false);
  const [myTab, setMyTab] = useState<MyTab>('threads');
  const [checkState, setCheckState] = useState<{ account: string; today: boolean }>({ account: '', today: false });
  const [checkingIn, setCheckingIn] = useState(false);
  const [switchingId, setSwitchingId] = useState('');
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null);

  const u = profile.data;
  const account = u?.account ?? '';
  const identities = u?.identities ?? [];

  if (account && checkState.account !== account) {
    let today = false;
    try {
      today = localStorage.getItem(`treehole.check-in.${account}`) === localDateKey();
    } catch {
      today = false;
    }
    setCheckState({ account, today });
  }
  const checkedToday = checkState.account === account && checkState.today;

  const checkIn = async () => {
    if (checkingIn || checkedToday) return;
    setCheckingIn(true);
    try {
      const res = await api.checkIn(authOpts(token));
      try { localStorage.setItem(`treehole.check-in.${account}`, localDateKey()); } catch { /* ignore */ }
      setCheckState({ account, today: true });
      qc.setQueryData(['profile', token], (old: User | undefined) =>
        old && res.fishCount !== undefined ? { ...old, fish: { ...(old.fish ?? {}), fishCount: res.fishCount } } : old,
      );
      toast(`签到成功，当前小鱼干 ${res.fishCount ?? 0}`, 'success');
    } catch (e) {
      if (isAlreadyCheckedInError(e)) {
        try { localStorage.setItem(`treehole.check-in.${account}`, localDateKey()); } catch { /* ignore */ }
        setCheckState({ account, today: true });
        qc.invalidateQueries({ queryKey: ['profile', token] });
        toast('今天已经签过到了', 'info');
      } else {
        toast('签到失败：' + errorMessage(e), 'error');
      }
    } finally {
      setCheckingIn(false);
    }
  };

  const switchIdentity = async (identity: Identity) => {
    const id = identity.model?.id;
    if (!id) return;
    setSwitchingId(id);
    try {
      const user = await api.setActiveIdentity(id, authOpts(token));
      qc.setQueryData(['profile', token], user);
      toast(`已切换到 ${identity.code ?? ''}`, 'success');
    } catch (e) {
      toast('切换失败：' + errorMessage(e), 'error');
    } finally {
      setSwitchingId('');
    }
  };

  const claimIdentity = () => {
    setConfirm({
      title: '领取一个新身份？',
      message: `本月剩余 ${quota.data?.monthlyRemain ?? 0} 个，总计剩余 ${quota.data?.remain ?? 0} 个。`,
      confirmLabel: '领取',
      onConfirm: async () => {
        try {
          const user = await api.createIdentity(authOpts(token));
          qc.setQueryData(['profile', token], user);
          qc.invalidateQueries({ queryKey: ['quota', token] });
          toast('已领取新身份', 'success');
        } catch (e) {
          toast('领取失败：' + errorMessage(e), 'error');
        }
      },
    });
  };

  const disableIdentity = (identity: Identity) => {
    const id = identity.model?.id;
    if (!id) return;
    setConfirm({
      title: `删除身份「${identity.code ?? ''}」？`,
      message: '删除后无法恢复。',
      confirmLabel: '删除',
      danger: true,
      onConfirm: async () => {
        try {
          const user = await api.disableIdentity(id, authOpts(token));
          qc.setQueryData(['profile', token], user);
          toast('已删除身份', 'success');
        } catch (e) {
          toast('删除失败：' + errorMessage(e), 'error');
        }
      },
    });
  };

  return (
    <>
      <div className="page-head"><div className="page-title">我的</div></div>
      <div className="profile-scroll">
        {profile.isPending && <div className="center">加载中…</div>}
        {profile.isError && <div className="center">{errorMessage(profile.error)}</div>}
        {u && (
          <>
            <div className="profile-head">
              <div className="avatar lg" style={{ background: avatarColor(u.account) }}>{initialOf(u.account)}</div>
              <div style={{ flex: 1 }}>
                <div className="profile-name">{u.account || '（未登录信息）'}</div>
                <div className="profile-sub">小鱼干 {u.fish?.fishCount ?? 0}</div>
              </div>
              <button className="btn-primary btn-inline" disabled={checkingIn || checkedToday} onClick={checkIn}>
                {checkedToday ? '已签到' : checkingIn ? '签到中…' : '每日签到'}
              </button>
            </div>

            <div className="stats-grid">
              <div className="stat-cell"><div className="stat-num">{stats.data?.threadCount ?? '-'}</div><div className="stat-label">发帖</div></div>
              <div className="stat-cell"><div className="stat-num">{stats.data?.postCount ?? '-'}</div><div className="stat-label">回复</div></div>
              <div className="stat-cell"><div className="stat-num">{stats.data?.gotLikeCount ?? '-'}</div><div className="stat-label">获赞</div></div>
              <div className="stat-cell"><div className="stat-num">{stats.data?.gotHateCount ?? '-'}</div><div className="stat-label">获踩</div></div>
              <div className="stat-cell"><div className="stat-num">{stats.data?.sentLikeCount ?? '-'}</div><div className="stat-label">送出赞</div></div>
              <div className="stat-cell"><div className="stat-num">{stats.data?.sentHateCount ?? '-'}</div><div className="stat-label">送出踩</div></div>
            </div>

            <div className="section-head-row">
              <div className="label" style={{ margin: 0 }}>我的身份</div>
              <button className="btn-small" onClick={claimIdentity}>领取身份（月余 {quota.data?.monthlyRemain ?? '-'} / 总余 {quota.data?.remain ?? '-'}）</button>
            </div>
            <div className="identities">
              {identities.length === 0 && <span className="profile-sub">暂无身份</span>}
              {identities.map((i) => {
                const id = i.model?.id ?? '';
                const normal = (i.status ?? 0) === 0;
                return (
                  <div key={id} className={'identity-chip' + (i.isActive ? ' active' : '')}>
                    <span>{i.code}</span>
                    {i.isActive ? <em>当前</em> : null}
                    {!normal ? <em>已停用</em> : !i.isActive ? (
                      <button disabled={switchingId === id} onClick={() => switchIdentity(i)}>切换</button>
                    ) : null}
                    {normal ? <button className="danger" onClick={() => disableIdentity(i)}>删除</button> : null}
                  </div>
                );
              })}
            </div>

            <div className="profile-actions">
              <button className="btn-ghost" onClick={() => setSettingsOpen(true)}>偏好设置</button>
              <button className="btn-ghost" onClick={() => setRsaOpen(true)}>RSA 工具</button>
              <button className="btn-ghost" onClick={onSignOut}>退出登录</button>
            </div>

            <div className="section-head-row" style={{ marginTop: 26 }}>
              <div className="seg">
                {MY_TABS.map((t) => (
                  <button key={t.key} className={myTab === t.key ? 'active' : ''} onClick={() => setMyTab(t.key)}>{t.label}</button>
                ))}
              </div>
            </div>
            <div className="my-content">
              {myTab === 'posts' ? (
                <MyPostsList token={token} onOpenThread={onOpenThread} />
              ) : (
                <MyThreadList key={myTab} tab={myTab} token={token} onOpenThread={onOpenThread} />
              )}
            </div>
          </>
        )}
      </div>

      {settingsOpen && <SettingsModal token={token} onClose={() => setSettingsOpen(false)} />}
      {rsaOpen && <RsaTool onClose={() => setRsaOpen(false)} />}
      {confirm && <ConfirmModal spec={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
