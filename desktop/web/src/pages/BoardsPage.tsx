import { errorMessage } from '../api/client';
import { useBrowsableTags, useCategories } from '../lib/hooks';

interface Props {
  token: string;
  onOpenCategory: (categoryId: string, label: string) => void;
  onOpenTag: (tagId: string, label: string) => void;
}

export default function BoardsPage({ token, onOpenCategory, onOpenTag }: Props) {
  const cats = useCategories(token);
  const tags = useBrowsableTags(token);

  return (
    <>
      <div className="page-head"><div className="page-title">版块</div></div>
      <div className="boards-page">
        <div className="section-label">分区</div>
        {cats.isPending && <div className="center">加载中…</div>}
        {cats.isError && <div className="center">{errorMessage(cats.error)}</div>}
        <div className="boards-grid">
          {(cats.data?.categories ?? []).map((c) => (
            <button key={c.model?.id} className="board-card" onClick={() => onOpenCategory(c.model?.id || '', c.name || '')}>
              <span className="board-name">{c.name}</span>
              {c.hideInTimeline?.value ? <span className="board-hint">不在时间线显示</span> : null}
            </button>
          ))}
        </div>

        <div className="section-label" style={{ marginTop: 24 }}>标签</div>
        {tags.isPending && <div className="center">加载中…</div>}
        {tags.isError && <div className="center">{errorMessage(tags.error)}</div>}
        <div className="boards-tags">
          {(tags.data?.tags ?? []).map((tag) => (
            <button key={tag.model?.id} className="chip tag-chip" onClick={() => onOpenTag(tag.model?.id || '', tag.name || '')}>
              #{tag.name}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
