import { useEffect, useState, type ComponentType } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { api, authOpts } from './api/client';
import LoginPage from './pages/LoginPage';
import TimelinePage, { type BoardFilter } from './pages/TimelinePage';
import SearchPage from './pages/SearchPage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import BoardsPage from './pages/BoardsPage';
import ThreadDetail from './pages/ThreadDetail';
import Compose from './pages/Compose';
import { ToastProvider } from './components/Toast';
import { resolveThemeMode, useThemePreference } from './lib/theme';
import {
  IconBell,
  IconFlame,
  IconHash,
  IconHome,
  IconLogOut,
  IconPencil,
  IconSearch,
  IconUser,
} from './lib/icons';

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15000 } },
});

const TOKEN_KEY = 'th_token';
type Tab = 'timeline' | 'trend' | 'boards' | 'search' | 'notifications' | 'profile';

function loadToken(): string {
  const dev = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_DEV_TOKEN) || '';
  try {
    return localStorage.getItem(TOKEN_KEY) || dev;
  } catch {
    return dev;
  }
}

const NAV: { key: Tab; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { key: 'timeline', label: '时间线', Icon: IconHome },
  { key: 'trend', label: '热门', Icon: IconFlame },
  { key: 'boards', label: '版块', Icon: IconHash },
  { key: 'search', label: '搜索', Icon: IconSearch },
  { key: 'notifications', label: '通知', Icon: IconBell },
  { key: 'profile', label: '我的', Icon: IconUser },
];

function AppInner() {
  const [token, setToken] = useState(loadToken());
  const [tab, setTab] = useState<Tab>('timeline');
  const [selected, setSelected] = useState<{ id: string; floor?: string } | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [boardFilter, setBoardFilter] = useState<BoardFilter | null>(null);
  const themePref = useThemePreference();

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = resolveThemeMode(themePref, mq.matches);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [themePref]);

  const unread = useQuery({
    queryKey: ['unread', token],
    queryFn: () => api.getUnreadNotificationCount(authOpts(token)),
    enabled: !!token,
    staleTime: 30_000,
  });

  const signIn = (tk: string) => {
    try { localStorage.setItem(TOKEN_KEY, tk); } catch { /* ignore */ }
    setToken(tk);
  };
  const signOut = () => {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
    setToken('');
    setSelected(null);
    setBoardFilter(null);
    setTab('timeline');
  };

  if (!token) return <LoginPage onSignedIn={signIn} />;

  const feed = tab === 'timeline' || tab === 'trend' || tab === 'search';
  const unreadCount = Number(unread.data?.count ?? 0);

  const openThread = (id: string, floor?: string) => {
    setTab('timeline');
    setBoardFilter(null);
    setSelected({ id, floor });
  };

  const openTag = (tagId: string, label?: string) => {
    setTab('timeline');
    setBoardFilter({ tagId, label: label ? `#${label}` : undefined });
    setSelected(null);
  };

  const openCategory = (categoryId: string, label: string) => {
    setTab('timeline');
    setBoardFilter({ categoryId, label });
    setSelected(null);
  };

  return (
    <div className="app-shell">
      <nav className="rail">
        <img className="rail-logo" src="/app-icon.png" alt="亦可赛艇" />
        {NAV.map(({ key, label, Icon }) => (
          <button key={key} title={label} className={'rail-item' + (tab === key ? ' active' : '')} onClick={() => setTab(key)}>
            <Icon size={22} />
            {key === 'notifications' && unreadCount > 0 ? (
              <span className="rail-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
            ) : null}
          </button>
        ))}
        <div className="rail-spacer" />
        <button className="rail-item" title="退出登录" onClick={signOut}><IconLogOut size={22} /></button>
      </nav>

      {feed ? (
        <>
          <section className="list-col">
            {tab === 'search' ? (
              <SearchPage token={token} selected={selected?.id ?? null} onSelect={(id, floor) => setSelected({ id, floor })} onOpenTag={openTag} />
            ) : (
              <TimelinePage
                token={token}
                kind={tab === 'trend' ? 'trend' : 'timeline'}
                selected={selected?.id ?? null}
                onSelect={(id, floor) => setSelected({ id, floor })}
                filter={tab === 'timeline' ? boardFilter : null}
                onClearFilter={() => setBoardFilter(null)}
                onCategoryChange={(categoryId) => setBoardFilter(categoryId ? { categoryId, label: undefined } : null)}
                onOpenTag={openTag}
              />
            )}
            {tab === 'timeline' && (
              <button className="fab" title="发帖" onClick={() => setComposeOpen(true)}><IconPencil size={22} /></button>
            )}
          </section>
          <section className="detail-col">
            <div className="detail-wrap">
              {selected ? (
                <ThreadDetail
                  key={`${selected.id}:${selected.floor ?? ''}`}
                  token={token}
                  threadId={selected.id}
                  initialFloor={selected.floor}
                  onOpenTag={openTag}
                  onDeleted={() => setSelected(null)}
                />
              ) : (
                <div className="empty-detail">从左侧选择帖子查看详情</div>
              )}
            </div>
          </section>
        </>
      ) : (
        <section className="main-col">
          {tab === 'boards' ? (
            <BoardsPage token={token} onOpenCategory={openCategory} onOpenTag={openTag} />
          ) : tab === 'notifications' ? (
            <NotificationsPage token={token} onOpenThread={openThread} />
          ) : (
            <ProfilePage
              token={token}
              onOpenThread={openThread}
              onSignOut={signOut}
            />
          )}
        </section>
      )}

      {composeOpen && <Compose token={token} onClose={() => setComposeOpen(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <QueryClientProvider client={qc}>
        <AppInner />
      </QueryClientProvider>
    </ToastProvider>
  );
}
