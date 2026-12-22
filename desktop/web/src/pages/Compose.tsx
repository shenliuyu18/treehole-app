import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';

export default function Compose({ token, onClose }: { token: string; onClose: () => void }) {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['cats', token], queryFn: () => api.getAllCategories(authOpts(token)) });
  const profile = useQuery({ queryKey: ['profile', token], queryFn: () => api.getProfile(authOpts(token)) });
  const identities = (profile.data?.identities ?? []).filter((i) => (i.status ?? 0) === 0);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [identityCode, setIdentityCode] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const activeIdentity = identityCode || identities.find((i) => i.isActive)?.code || identities[0]?.code || '';

  const submit = async () => {
    if (!categoryId) { setErr('请选择分区'); return; }
    if (!content.trim()) { setErr('内容不能为空'); return; }
    if (!activeIdentity) { setErr('暂无可用身份'); return; }
    setBusy(true); setErr('');
    try {
      await api.putThread({ title: title.trim() || undefined, categoryId, identityCode: activeIdentity, content }, authOpts(token));
      qc.invalidateQueries({ queryKey: ['threads'] });
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>发布主题帖</span>
          <button className="modal-x" onClick={onClose}>×</button>
        </div>

        <div className="field">
          <div className="label">标题（可选）</div>
          <div className="input-row"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="给帖子起个标题" /></div>
        </div>

        <div className="field">
          <div className="label">分区</div>
          <div className="chips" style={{ padding: 0 }}>
            {(cats.data?.categories ?? []).filter((c) => !c.hideInTimeline?.value).map((c) => (
              <button key={c.model?.id} className={'chip' + (categoryId === c.model?.id ? ' active' : '')} onClick={() => setCategoryId(c.model?.id || '')}>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="label">发布身份</div>
          <div className="chips" style={{ padding: 0 }}>
            {identities.length === 0 && <span className="profile-sub">暂无可用身份</span>}
            {identities.map((i) => (
              <button key={i.model?.id} className={'chip' + (activeIdentity === i.code ? ' active' : '')} onClick={() => setIdentityCode(i.code || '')}>
                {i.code}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="label">内容</div>
          <textarea className="compose-text" value={content} onChange={(e) => setContent(e.target.value)} placeholder="写点什么…（支持 Markdown）" rows={6} />
        </div>

        {err ? <div className="err">{err}</div> : null}
        <button className="btn-primary" disabled={busy} onClick={submit}>{busy ? '发布中…' : '发布'}</button>
      </div>
    </div>
  );
}
