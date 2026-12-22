import { useState } from 'react';
import { IdentityType, type Post, type Thread } from '../grpc/types';
import { postDisplay } from '../lib/fold';
import type { DisplayPrefs } from '../lib/prefs';
import { contentRsaHint } from '../lib/rsa';
import { avatarColor, fmtTime, initialOf, tsToMs } from '../lib/format';
import { IconCopy, IconFlag, IconHate, IconLike, IconQuote, IconTrash } from '../lib/icons';
import type { RsaHintParams } from '../lib/rsa';
import { Markdown } from './Markdown';

export function PostItem({
  post,
  thread,
  prefs,
  highlighted,
  onReply,
  onRate,
  onAppreciate,
  onReport,
  onDelete,
  onCopyLink,
  onOpenRsa,
}: {
  post: Post;
  thread: Thread;
  prefs?: DisplayPrefs;
  highlighted?: boolean;
  onReply: (post: Post) => void;
  onRate: (post: Post, click: 'like' | 'hate') => void;
  onAppreciate: (post: Post) => void;
  onReport: (post: Post) => void;
  onDelete: (post: Post) => void;
  onCopyLink: (post: Post) => void;
  onOpenRsa: (hint: RsaHintParams) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const display = postDisplay(post, prefs);
  const code = post.identityCode || post.identity?.code || '匿名';
  const isOwner = !!post.identityCode && post.identityCode === thread.identityCode;
  const isAdmin = post.identity?.type === IdentityType.ADMIN;
  const disableHate = thread.disableHate?.value === true;
  const timeMs = tsToMs(post.model?.createdAt);

  if (display.kind === 'hidden') {
    return (
      <div className="post notice-card" id={post.floor ? `post-${post.floor}` : undefined}>
        <div className="notice-row">
          <span className="notice-text">{post.floor ? `${post.floor} 楼 · ` : ''}{display.reason}</span>
        </div>
      </div>
    );
  }

  if (display.kind === 'collapsed' && !revealed) {
    return (
      <div className="post notice-card" id={post.floor ? `post-${post.floor}` : undefined}>
        <div className="notice-row">
          <span className="notice-text">{post.floor ? `${post.floor} 楼 · ` : ''}{display.reason}</span>
          <button className="reveal-btn" onClick={() => setRevealed(true)}>仍要查看</button>
        </div>
      </div>
    );
  }

  const content = post.content || post.preview || '';
  const rsaHint = contentRsaHint(content);
  const net = Number(post.likeCount || '0') - Number(post.hateCount || '0');
  const quoteFloor = post.replyToFloor?.value ?? post.replyToPost?.floor;
  const quoteCode = post.replyToIdentityCode?.value || post.replyToPost?.identityCode;
  const quotePreview = post.replyToPost?.preview || post.replyToPost?.content || '';

  return (
    <div className={'post' + (highlighted ? ' highlighted' : '')} id={post.floor ? `post-${post.floor}` : undefined}>
      <div className="post-top">
        <div className="avatar" style={{ background: avatarColor(code) }}>{initialOf(code)}</div>
        <div className="author-name">{code}</div>
        {isOwner ? <span className="mini-badge">楼主</span> : null}
        {!isOwner && isAdmin ? <span className="mini-badge">管理员</span> : null}
        <div className="author-time">{fmtTime(timeMs)}</div>
        <div className="floor">{post.floor} 楼</div>
      </div>

      {(quoteFloor || quoteCode || quotePreview) ? (
        <div className="quote-box">
          <div className="quote-title">
            回复 #{quoteFloor ?? '?'}{quoteCode ? ` @${quoteCode}` : ''}：
          </div>
          {quotePreview ? <div className="quote-body">{quotePreview}</div> : null}
        </div>
      ) : null}

      <div style={{ marginTop: 10 }}><Markdown content={content} /></div>

      {rsaHint ? (
        <button className="rsa-hint" onClick={() => onOpenRsa(rsaHint)}>
          识别到{rsaHint.cipher ? '密文' : '公钥'}，打开 RSA 工具
        </button>
      ) : null}

      <div className="post-foot">
        <button className={'act-btn' + (post.isAppreciated ? ' active' : '')} disabled={!!post.isAppreciated} onClick={() => onAppreciate(post)}>
          🐟 {post.appreciationCount ?? 0}
        </button>
        <button className={'act-btn' + (post.isLike ? ' active' : '')} disabled={!!post.isHate} onClick={() => onRate(post, 'like')}>
          <IconLike size={13} /> {net}
        </button>
        {!disableHate ? (
          <button className={'act-btn' + (post.isHate ? ' active danger' : '')} disabled={!!post.isLike} onClick={() => onRate(post, 'hate')}>
            <IconHate size={13} />
          </button>
        ) : null}
        <button className="act-btn" onClick={() => onReply(post)}><IconQuote size={13} /> 回复</button>
        <button className="act-btn" onClick={() => onCopyLink(post)}><IconCopy size={13} /></button>
        <div className="menu-anchor">
          <button className="act-btn" onClick={() => setMenuOpen((v) => !v)}>···</button>
          {menuOpen ? (
            <div className="menu-pop right">
              <button onClick={() => { setMenuOpen(false); onCopyLink(post); }}>复制本楼链接</button>
              <button onClick={() => { setMenuOpen(false); onReport(post); }}><IconFlag size={13} /> 举报</button>
              {post.canDelete ? (
                <button className="danger" onClick={() => { setMenuOpen(false); onDelete(post); }}><IconTrash size={13} /> 删除</button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
