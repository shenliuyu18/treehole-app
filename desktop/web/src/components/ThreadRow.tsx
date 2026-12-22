import type { Thread } from '../grpc/types';
import { fieldTimeToMs, fmtTime, formatThreadId, tsToMs } from '../lib/format';
import { IconChat, IconEye, IconLike } from '../lib/icons';

export function ThreadRow({ t, active, onClick }: { t: Thread; active: boolean; onClick: () => void }) {
  const time = fmtTime(tsToMs(t.model?.createdAt)) || fmtTime(fieldTimeToMs(t.lastReplyAt));
  return (
    <div className={'card' + (active ? ' selected' : '')} onClick={onClick}>
      <div className="meta-row">
        <span className="idbadge">{formatThreadId(t.model?.id)}</span>
        <span className="time">{time}</span>
      </div>
      <div className="title">{t.title || formatThreadId(t.model?.id)}</div>
      {(t.preview || t.content) ? <div className="preview">{t.preview || t.content}</div> : null}
      <div className="foot">
        {t.category?.name ? <span className="tagbadge">{t.category.name}</span> : null}
        {(t.tags ?? []).map((tag) => (
          <span key={tag.model?.id || tag.name} className="tagbadge topic">#{tag.name}</span>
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
