import { useQuery } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import { fieldTimeToMs, fmtTime, tsToMs } from '../lib/format';

export default function NotificationsPage({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ['notifications', token],
    queryFn: () => api.getAllNotifications({ pageSize: '30' }, authOpts(token)),
  });
  const list = q.data?.notifications ?? [];
  const typeLabel = (t?: number) => (t === 0 ? '主题回复' : t === 1 ? '帖子回复' : '系统');

  return (
    <>
      <div className="page-head"><div className="page-title">通知</div></div>
      <div className="list wide">
        {q.isPending && <div className="center">加载中…</div>}
        {q.isError && <div className="center">{errorMessage(q.error)}</div>}
        {!q.isPending && !q.isError && list.length === 0 && <div className="center">暂无通知</div>}
        {list.map((n) => (
          <div className="card" key={n.model?.id} style={{ cursor: 'default' }}>
            <div className="meta-row">
              <span className="idbadge">{typeLabel(n.type)}</span>
              <span className="time">{fmtTime(tsToMs(n.model?.createdAt) || fieldTimeToMs(n.lastUpdateAt))}</span>
            </div>
            <div className="content" style={{ marginTop: 8, fontSize: 14 }}>{n.message || '（无内容）'}</div>
          </div>
        ))}
      </div>
    </>
  );
}
