import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, authOpts } from '../api/client';
import { avatarColor, initialOf } from '../lib/format';
import SettingsModal from './SettingsModal';
import RsaTool from './RsaTool';

export default function ProfilePage({ token }: { token: string }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rsaOpen, setRsaOpen] = useState(false);

  const p = useQuery({ queryKey: ['profile', token], queryFn: () => api.getProfile(authOpts(token)) });
  const stats = useQuery({ queryKey: ['userstats', token], queryFn: () => api.getUserStats(authOpts(token)) });
  const u = p.data;
  const identities = (u?.identities ?? []).filter((i) => (i.status ?? 0) === 0);

  return (
    <>
      <div className="page-head"><div className="page-title">我的</div></div>
      <div className="profile">
        <div className="profile-head">
          <div className="avatar lg" style={{ background: avatarColor(u?.account) }}>{initialOf(u?.account)}</div>
          <div>
            <div className="profile-name">{u?.account || '（未登录信息）'}</div>
            <div className="profile-sub">小鱼干 {u?.fish?.fishCount ?? 0}</div>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-cell"><div className="stat-num">{stats.data?.threadCount ?? '-'}</div><div className="stat-label">发帖</div></div>
          <div className="stat-cell"><div className="stat-num">{stats.data?.postCount ?? '-'}</div><div className="stat-label">回复</div></div>
          <div className="stat-cell"><div className="stat-num">{stats.data?.gotLikeCount ?? '-'}</div><div className="stat-label">获赞</div></div>
        </div>

        <div className="label" style={{ marginTop: 22 }}>我的身份</div>
        <div className="identities">
          {identities.length === 0 && <span className="profile-sub">暂无身份</span>}
          {identities.map((i) => (
            <span key={i.model?.id} className={'chip' + (i.isActive ? ' active' : '')}>{i.code}</span>
          ))}
        </div>

        <div className="profile-actions">
          <button className="btn-ghost" onClick={() => setSettingsOpen(true)}>偏好设置</button>
          <button className="btn-ghost" onClick={() => setRsaOpen(true)}>RSA 工具</button>
        </div>
      </div>

      {settingsOpen && <SettingsModal token={token} onClose={() => setSettingsOpen(false)} />}
      {rsaOpen && <RsaTool onClose={() => setRsaOpen(false)} />}
    </>
  );
}
