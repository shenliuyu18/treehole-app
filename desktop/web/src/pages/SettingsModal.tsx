import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import type { Setting } from '../grpc/types';

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>{label}</span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function SettingsForm({ token, cur, onClose }: { token: string; cur?: Setting; onClose: () => void }) {
  const qc = useQueryClient();
  const [inactiveRead, setInactiveRead] = useState(cur?.inactiveRead?.value === true);
  const [hideBadThreads, setHideBadThreads] = useState(cur?.hideBadThreads?.value === true);
  const [hideBadPosts, setHideBadPosts] = useState(cur?.hideBadPosts?.value === true);
  const [push, setPush] = useState(cur?.enablePushNotifications?.value === true);
  const [words, setWords] = useState(cur?.filteredWords || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const save = async () => {
    setBusy(true); setErr('');
    try {
      const setting: Setting = {
        filteredWords: words,
        inactiveRead: { value: inactiveRead },
        hideBadThreads: { value: hideBadThreads },
        hideBadPosts: { value: hideBadPosts },
        enablePushNotifications: { value: push },
        enableUtilities: cur?.enableUtilities,
        filteredTagIds: cur?.filteredTagIds,
        filteredCategoryIds: cur?.filteredCategoryIds,
      };
      await api.updateSetting(setting, authOpts(token));
      qc.invalidateQueries({ queryKey: ['profile', token] });
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Toggle label="置灰已读帖子" checked={inactiveRead} onChange={setInactiveRead} />
      <Toggle label="折叠点踩较多的帖子" checked={hideBadThreads} onChange={setHideBadThreads} />
      <Toggle label="折叠点踩较多的楼层" checked={hideBadPosts} onChange={setHideBadPosts} />
      <Toggle label="推送通知" checked={push} onChange={setPush} />
      <div className="field">
        <div className="label">屏蔽词（逗号分隔）</div>
        <div className="input-row"><input value={words} onChange={(e) => setWords(e.target.value)} placeholder="例如：广告,代写" /></div>
      </div>
      {err ? <div className="err">{err}</div> : null}
      <button className="btn-primary" disabled={busy} onClick={save}>{busy ? '保存中…' : '保存'}</button>
    </>
  );
}

export default function SettingsModal({ token, onClose }: { token: string; onClose: () => void }) {
  const profile = useQuery({ queryKey: ['profile', token], queryFn: () => api.getProfile(authOpts(token)) });

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><span>偏好设置</span><button className="modal-x" onClick={onClose}>×</button></div>
        {profile.isPending ? (
          <div className="center">加载中…</div>
        ) : (
          <SettingsForm token={token} cur={profile.data?.setting} onClose={onClose} />
        )}
      </div>
    </div>
  );
}
