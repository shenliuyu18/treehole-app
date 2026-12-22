import { useState, type ComponentType } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LoginPage from './pages/LoginPage';
import TimelinePage from './pages/TimelinePage';
import SearchPage from './pages/SearchPage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import ThreadDetail from './pages/ThreadDetail';
import Compose from './pages/Compose';
import { IconBell, IconFlame, IconHome, IconPencil, IconSearch, IconUser } from './lib/icons';

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15000 } },
});

const TOKEN_KEY = 'th_token';
type Tab = 'timeline' | 'trend' | 'search' | 'notifications' | 'profile';

function loadToken(): string {
  const dev = ((import.meta as any).env?.VITE_DEV_TOKEN as string) || '';
  try {
    return localStorage.getItem(TOKEN_KEY) || dev;
  } catch {
    return dev;
  }
}

const NAV: { key: Tab; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { key: 'timeline', label: '时间线', Icon: IconHome },
  { key: 'trend', label: '热门', Icon: IconFlame },
  { key: 'search', label: '搜索', Icon: IconSearch },
  { key: 'notifications', label: '通知', Icon: IconBell },
  { key: 'profile', label: '我的', Icon: IconUser },
];

export default function App() {
  const [token, setToken] = useState(loadToken());
  const [tab, setTab] = useState<Tab>('timeline');
  const [selected, setSelected] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);

  const signIn = (tk: string) => {
    try { localStorage.setItem(TOKEN_KEY, tk); } catch {}
    setToken(tk);
  };
  const signOut = () => {
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
    setToken('');
    setSelected(null);
  };

  if (!token) return <LoginPage onSignedIn={signIn} />;

  const feed = tab === 'timeline' || tab === 'trend' || tab === 'search';

  return (
    <QueryClientProvider client={qc}>
      <div className="app-shell">
        <nav className="rail">
          <img className="rail-logo" src="/app-icon.png" alt="亦可赛艇" />
          {NAV.map(({ key, label, Icon }) => (
            <button key={key} title={label} className={'rail-item' + (tab === key ? ' active' : '')} onClick={() => setTab(key)}>
              <Icon size={22} />
            </button>
          ))}
          <div className="rail-spacer" />
          <button className="rail-item" title="退出登录" onClick={signOut}><IconUser size={22} /></button>
        </nav>

        {feed ? (
          <>
            <section className="list-col">
              {tab === 'search' ? (
                <SearchPage token={token} selected={selected} onSelect={setSelected} />
              ) : (
                <TimelinePage token={token} kind={tab as 'timeline' | 'trend'} selected={selected} onSelect={setSelected} />
              )}
              {tab === 'timeline' && (
                <button className="fab" title="发帖" onClick={() => setComposeOpen(true)}><IconPencil size={22} /></button>
              )}
            </section>
            <section className="detail-col">
              <div className="detail-wrap">
                {selected ? (
                  <ThreadDetail token={token} threadId={selected} />
                ) : (
                  <div className="empty-detail">从左侧选择帖子查看详情</div>
                )}
              </div>
            </section>
          </>
        ) : (
          <section className="main-col">
            {tab === 'notifications' ? <NotificationsPage token={token} /> : <ProfilePage token={token} />}
          </section>
        )}
        {composeOpen && <Compose token={token} onClose={() => setComposeOpen(false)} />}
      </div>
    </QueryClientProvider>
  );
}
