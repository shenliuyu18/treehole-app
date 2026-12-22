import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import type { Post } from '../grpc/types';
import { avatarColor, fmtTime, formatThreadId, initialOf, tsToMs } from '../lib/format';
import { IconChat, IconEye, IconLike, IconSend } from '../lib/icons';
import { Markdown } from '../components/Markdown';

export default function ThreadDetail({ token, threadId }: { token: string; threadId: string }) {
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const thread = useQuery({
    queryKey: ['thread', threadId, token],
    queryFn: () => api.getThread(threadId, { ...authOpts(token), shouldStatistic: true }),
  });
  const posts = useQuery({
    queryKey: ['posts', threadId, token],
    queryFn: () => api.getThreadPostsEx({ threadId, size: 50, sort: 0 }, authOpts(token)),
  });
  const profile = useQuery({
    queryKey: ['profile', token],
    queryFn: () => api.getProfile(authOpts(token)),
  });

  const identities = (profile.data?.identities ?? []).filter((i) => (i.status ?? 0) === 0);
  const identity = identities.find((i) => i.isActive)?.code || identities[0]?.code || '';

  const t = thread.data;
  const plist: Post[] = posts.data?.posts ?? [];

  const send = async () => {
    const content = reply.trim();
    if (!content) return;
    if (!identity) { alert('暂无可用身份，请在「我的」中领取身份'); return; }
    setSending(true);
    try {
      await api.putPost({ threadId, identityCode: identity, content }, authOpts(token));
      setReply('');
      posts.refetch();
      thread.refetch();
    } catch (e) { alert(errorMessage(e)); }
    finally { setSending(false); }
  };

  if (thread.isPending) return <div className="center">加载中…</div>;
  if (thread.isError || !t) return <div className="center">{errorMessage(thread.error)}</div>;

  return (
    <>
      <div className="detail-head">
        <div className="meta-row">
          <span className="idbadge">{formatThreadId(threadId)}</span>
          <span className="time">{t.category?.name ? `${t.category.name} › ` : ''}{fmtTime(tsToMs(t.model?.createdAt))}</span>
        </div>
        {t.title ? <div className="detail-title">{t.title}</div> : null}
        <div className="author">
          <div className="avatar" style={{ background: avatarColor(t.identityCode || t.identity?.code) }}>
            {initialOf(t.identityCode || t.identity?.code)}
          </div>
          <div>
            <div className="author-name">{t.identity?.code || t.identityCode || '匿名'}</div>
            <div className="author-time">{fmtTime(tsToMs(t.model?.createdAt))}</div>
          </div>
        </div>
        <div style={{ marginTop: 14 }}><Markdown content={t.content || ''} /></div>
        {(t.tags ?? []).length > 0 ? (
          <div className="foot" style={{ marginTop: 12 }}>
            {(t.tags ?? []).map((tag) => (
              <span key={tag.model?.id || tag.name} className="tagbadge topic">#{tag.name}</span>
            ))}
          </div>
        ) : null}
        <div className="detail-actions">
          <span className="stat"><IconLike size={15} /> {t.likeCount ?? 0}</span>
          <span className="stat"><IconChat size={15} /> {t.replyCount ?? 0}</span>
          <span className="stat"><IconEye size={15} /> {t.viewCount ?? 0}</span>
        </div>
      </div>

      <div className="posts">
        {posts.isPending && <div className="center">加载回复中…</div>}
        {!posts.isPending && plist.length === 0 && <div className="center">还没有人回帖</div>}
        {plist.map((p) => (
          <div className="post" key={p.model?.id || p.floor}>
            <div className="post-top">
              <div className="avatar" style={{ background: avatarColor(p.identityCode || p.identity?.code) }}>
                {initialOf(p.identityCode || p.identity?.code)}
              </div>
              <div className="author-name">{p.identity?.code || p.identityCode || '匿名'}</div>
              <div className="author-time">{fmtTime(tsToMs(p.model?.createdAt))}</div>
              <div className="floor">{p.floor} 楼</div>
            </div>
            <div style={{ marginTop: 10 }}><Markdown content={p.content || ''} /></div>
            <div className="post-foot">
              <span className="stat"><IconLike size={13} /> {p.likeCount ?? 0}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="replybar">
        <input
          className="reply-input"
          placeholder={identity ? `以「${identity}」身份回帖…` : '写回帖…'}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
        />
        <button className="btn-send" disabled={sending || !reply.trim()} onClick={send}>
          <IconSend size={16} />
        </button>
      </div>
    </>
  );
}
