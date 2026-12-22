import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import { useAllTags, useCategories, useProfile } from '../lib/hooks';
import { useToast } from '../lib/toast';

const DRAFT_KEY = 'treehole.draft.thread';

interface ThreadDraft {
  title?: string;
  content?: string;
  categoryId?: string;
  tagIds?: string[];
  identityCode?: string;
}

function loadDraft(): ThreadDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as ThreadDraft) : {};
  } catch {
    return {};
  }
}

export default function Compose({ token, onClose }: { token: string; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const cats = useCategories(token);
  const tags = useAllTags(token);
  const profile = useProfile(token);
  const identities = (profile.data?.identities ?? []).filter((i) => (i.status ?? 0) === 0);

  const [draft] = useState(loadDraft);
  const [title, setTitle] = useState(draft.title ?? '');
  const [categoryId, setCategoryId] = useState(draft.categoryId ?? '');
  const [tagIds, setTagIds] = useState<string[]>(Array.isArray(draft.tagIds) ? draft.tagIds.map(String) : []);
  const [identityCode, setIdentityCode] = useState(draft.identityCode ?? '');
  const [content, setContent] = useState(draft.content ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const activeIdentity = identityCode || identities.find((i) => i.isActive)?.code || identities[0]?.code || '';

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const data: ThreadDraft = { title, content, categoryId, tagIds, identityCode: activeIdentity };
        localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
      } catch {
        // ignore quota errors
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [title, content, categoryId, tagIds, identityCode, activeIdentity]);

  const toggleTag = (id: string) => {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const submit = async () => {
    if (!categoryId) { setErr('请选择分区'); return; }
    if (!content.trim()) { setErr('内容不能为空'); return; }
    if (!activeIdentity) { setErr('暂无可用身份'); return; }
    setBusy(true); setErr('');
    try {
      await api.putThread({ title: title.trim() || undefined, categoryId, tagIds, identityCode: activeIdentity, content }, authOpts(token));
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      qc.invalidateQueries({ queryKey: ['threads'] });
      toast('发布成功', 'success');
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
          <div className="chips modal-chips">
            {(cats.data?.categories ?? []).filter((c) => !c.hideInTimeline?.value).map((c) => (
              <button key={c.model?.id} className={'chip' + (categoryId === c.model?.id ? ' active' : '')} onClick={() => setCategoryId(c.model?.id || '')}>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="label">标签（可选）</div>
          <div className="chips modal-chips">
            {(tags.data?.tags ?? []).filter((t) => !t.hide?.value).map((tag) => {
              const id = tag.model?.id || '';
              return (
                <button key={id} className={'chip' + (tagIds.includes(id) ? ' active' : '')} onClick={() => toggleTag(id)}>
                  #{tag.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <div className="label">发布身份</div>
          <div className="chips modal-chips">
            {identities.length === 0 && <span className="profile-sub">暂无可用身份</span>}
            {identities.map((i) => (
              <button key={i.model?.id} className={'chip' + (activeIdentity === i.code ? ' active' : '')} onClick={() => setIdentityCode(i.code || '')}>
                {i.code}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="label">内容（支持 Markdown）</div>
          <textarea className="compose-text" value={content} onChange={(e) => setContent(e.target.value)} placeholder="写点什么…" rows={7} />
        </div>

        {err ? <div className="err">{err}</div> : null}
        <button className="btn-primary" disabled={busy} onClick={submit}>{busy ? '发布中…' : '发布'}</button>
      </div>
    </div>
  );
}
