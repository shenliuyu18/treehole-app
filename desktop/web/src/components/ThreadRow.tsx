import { useState } from 'react';
import type { Thread } from '../grpc/types';
import { fieldTimeToMs, fmtTime, formatThreadId, tsToMs } from '../lib/format';
import { threadDisplay } from '../lib/fold';
import type { DisplayPrefs } from '../lib/prefs';
import { IconChat, IconEye, IconLike } from '../lib/icons';

export function ThreadRow({
  t,
  active,
  onClick,
  prefs,
  onTagClick,
}: {
  t: Thread;
  active: boolean;
  onClick: () => void;
  prefs?: DisplayPrefs;
  onTagClick?: (tagId: string, label: string) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const display = threadDisplay(t, prefs);
  const id = t.model?.id;

  if (display.kind === 'hidden') {
    return (
      <div className="card notice-card">
        <div className="notice-row">
          <span className="notice-text">{display.reason}</span>
        </div>
      </div>
    );
  }

  if (display.kind === 'collapsed' && !revealed) {
    return (
      <div className="card notice-card">
        <div className="notice-row">
          <span className="notice-text">{display.reason}</span>
          <button className="reveal-btn" onClick={() => setRevealed(true)}>仍要查看</button>
        </div>
      </div>
    );
  }

  const dimmed = prefs?.dimRead && t.hasRead;
  const time = fmtTime(tsToMs(t.model?.createdAt)) || fmtTime(fieldTimeToMs(t.lastReplyAt));
  const preview = t.preview || t.content || '';

  return (
    <div className={'card' + (active ? ' selected' : '') + (dimmed ? ' dimmed' : '')} onClick={onClick}>
      <div className="meta-row">
        <span className="idbadge">{formatThreadId(id)}</span>
        <span className="time">{time}</span>
      </div>
      <div className="title">{t.title || formatThreadId(id)}</div>
      {preview ? <div className="preview">{preview}</div> : null}
      <div className="foot">
        {t.category?.name ? <span className="tagbadge">{t.category.name}</span> : null}
        {(t.tags ?? []).map((tag) => (
          <button
            key={tag.model?.id || tag.name}
            className="tagbadge topic clickable"
            onClick={(e) => {
              e.stopPropagation();
              if (tag.model?.id && onTagClick) onTagClick(tag.model.id, tag.name || '');
            }}
          >
            #{tag.name}
          </button>
        ))}
        <div className="stats">
          <span className="stat"><IconEye size={13} />{t.viewCount ?? 0}</span>
          <span className="stat"><IconLike size={13} />{t.likeCount ?? 0}</span>
          <span className="stat"><IconChat size={13} />{t.replyCount ?? 0}</span>
        </div>
      </div>
    </div>
  );
}
