import { useMemo, useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import type { Notification } from '../grpc/types';
import { fieldTimeToMs, fmtTime, tsToMs } from '../lib/format';
import { parseNotificationSource, notificationThreadTarget } from '../lib/notifications';
import { useToast } from '../lib/toast';
import { ConfirmModal, type ConfirmSpec } from '../components/Confirm';

const PAGE_SIZE = 10;

export default function NotificationsPage({
  token,
  onOpenThread,
}: {
  token: string;
  onOpenThread: (threadId: string, floor?: string) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null);

  const q = useInfiniteQuery({
    queryKey: ['notifications', onlyUnread, token],
    initialPageParam: '0',
    queryFn: ({ pageParam }) =>
      api.getAllNotifications({ last: pageParam, pageSize: String(PAGE_SIZE), onlyUnread }, authOpts(token)),
    getNextPageParam: (lastPage, allPages) => {
      const items = lastPage.notifications ?? [];
      if (items.length < PAGE_SIZE) return undefined;
      const next = items[items.length - 1]?.lastUpdateAt ?? '0';
      if (!next || next === '0') return undefined;
      const prev = allPages[allPages.length - 2];
      const prevItems = prev?.notifications ?? [];
      const prevCursor = prevItems.length ? prevItems[prevItems.length - 1]?.lastUpdateAt : undefined;
      if (prevCursor === next) return undefined;
      return next;
    },
  });

  const list: Notification[] = useMemo(() => {
    const seen = new Set<string>();
    const out: Notification[] = [];
    for (const page of q.data?.pages ?? []) {
      for (const n of page.notifications ?? []) {
        const id = n.model?.id;
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        out.push(n);
      }
    }
    return out;
  }, [q.data]);

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['unread', token] });
  };

  const open = async (n: Notification) => {
    const source = parseNotificationSource(n);
    if (!n.hasRead) {
      try {
        await api.putNotificationRead(n, authOpts(token));
        refreshAll();
      } catch {
        // navigation still proceeds
      }
    }
    const target = notificationThreadTarget(n);
    if (target) {
      onOpenThread(target.threadId, target.floor);
    } else if (source.kind === 'unknown') {
      toast(source.reason);
    } else {
      toast('无法跳转到该通知的来源');
    }
  };

  const markAll = () => {
    setConfirm({
      title: '全部标为已读？',
      confirmLabel: '全部已读',
      onConfirm: async () => {
        try {
          await api.putAllNotificationRead(authOpts(token));
          refreshAll();
          toast('已全部标为已读', 'success');
        } catch (e) {
          toast('操作失败：' + errorMessage(e), 'error');
        }
      },
    });
  };

  const typeLabel = (t?: number) => (t === 0 ? '主题回复' : t === 1 ? '帖子回复' : '系统');

  return (
    <>
      <div className="page-head page-head-row">
        <div className="page-title">通知</div>
        <div className="head-actions">
          <div className="seg">
            <button className={onlyUnread ? '' : 'active'} onClick={() => setOnlyUnread(false)}>全部</button>
            <button className={onlyUnread ? 'active' : ''} onClick={() => setOnlyUnread(true)}>未读</button>
          </div>
          <button className="btn-small" onClick={markAll}>全部已读</button>
        </div>
      </div>
      <div className="list wide" onScroll={(e) => {
        const el = e.currentTarget;
        if (q.hasNextPage && !q.isFetchingNextPage && el.scrollTop + el.clientHeight >= el.scrollHeight - 200) q.fetchNextPage();
      }}>
        {q.isPending && <div className="center">加载中…</div>}
        {q.isError && <div className="center">{errorMessage(q.error)}</div>}
        {!q.isPending && !q.isError && list.length === 0 && <div className="center">{onlyUnread ? '没有未读通知' : '暂无通知'}</div>}
        {list.map((n) => (
          <div
            key={n.model?.id || `${n.type}-${n.lastUpdateAt}`}
            className={'card notif-card' + (n.hasRead ? ' read' : ' unread')}
            onClick={() => open(n)}
          >
            <div className="meta-row">
              <span className="idbadge">{typeLabel(n.type)}</span>
              <span className="time">{fmtTime(tsToMs(n.model?.createdAt) || fieldTimeToMs(n.lastUpdateAt))}</span>
            </div>
            <div className="notif-msg">{n.message || '（无内容）'}</div>
          </div>
        ))}
        {q.isFetchingNextPage && <div className="center">加载更多…</div>}
        {!q.hasNextPage && list.length > 0 && <div className="center" style={{ padding: 16 }}>没有更多了</div>}
      </div>
      {confirm && <ConfirmModal spec={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
