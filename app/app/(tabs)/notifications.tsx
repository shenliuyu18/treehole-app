import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { api, authOpts, errorMessage } from '../../src/api/client';
import { ConfirmDialog } from '../../src/components/Dialog';
import { EmptyState, ErrorState, Loading } from '../../src/components/StateViews';
import { useToast } from '../../src/components/Toast';
import { decodeMessage } from '../../src/grpc/proto';
import { NotificationType, type Notification, type Post, type SystemMessage, type Thread } from '../../src/grpc/types';
import { useToken } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';
import { base64ToBytes } from '../../src/utils/bytes';
import { fieldTimeToMs, formatShortTime } from '../../src/utils/format';
import {
  NOTIFICATION_PAGE_SIZE,
  NOTIFICATION_TYPES,
  advanceNotificationCursors,
  hasMoreNotifications,
  initialNotificationCursors,
  mergeNotificationItems,
  type NotificationCursors,
  type NotificationStreamResult,
} from '../../src/utils/notifications';

type SourceInfo =
  | { kind: 'thread'; thread: Thread }
  | { kind: 'post'; post: Post }
  | { kind: 'system'; message: SystemMessage }
  | { kind: 'unknown'; reason: string };

function parseSource(notification: Notification): SourceInfo {
  const typeUrl = notification.source?.typeUrl ?? '';
  const short = typeUrl.split('/').pop() ?? '';
  const value = notification.source?.value;
  if (!value) return { kind: 'unknown', reason: '通知没有来源内容。' };
  try {
    const bytes = base64ToBytes(value);
    const type = notification.type ?? NotificationType.THREAD_REPLIED;
    if (type === NotificationType.THREAD_REPLIED && short === 'model.Thread') {
      return { kind: 'thread', thread: decodeMessage<Thread>('Thread', bytes) };
    }
    if (type === NotificationType.POST_REPLIED && short === 'model.Post') {
      return { kind: 'post', post: decodeMessage<Post>('Post', bytes) };
    }
    if (type === NotificationType.SYSTEM && short === 'model.SystemMessage') {
      return { kind: 'system', message: decodeMessage<SystemMessage>('SystemMessage', bytes) };
    }
  } catch {
    return { kind: 'unknown', reason: '通知来源内容无法解析。' };
  }
  return { kind: 'unknown', reason: '暂不支持此通知来源类型。' };
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const token = useToken();
  const [markAllOpen, setMarkAllOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  // Query each notification type separately and merge: the server may treat
  // `type` as a filter, and omitting it (proto3 default 0) could silently
  // drop post-reply and system notifications. Each type paginates on its own
  // cursor; one stream failing does not take the whole list down.
  const query = useInfiniteQuery({
    queryKey: ['notifications', false],
    enabled: !!token,
    initialPageParam: initialNotificationCursors(),
    queryFn: async ({ pageParam, signal }) => {
      const cursors = pageParam as NotificationCursors;
      const settled = await Promise.allSettled(
        NOTIFICATION_TYPES.map(async (type): Promise<NotificationStreamResult> => {
          const cursor = cursors[type];
          if (!cursor || cursor.done) return { type, items: [] };
          const res = await api.getAllNotifications(
            { last: cursor.last, pageSize: String(NOTIFICATION_PAGE_SIZE), onlyUnread: false, type },
            authOpts(token, signal),
          );
          return { type, items: res.notifications ?? [] };
        }),
      );
      const results: NotificationStreamResult[] = settled.map((outcome, i) =>
        outcome.status === 'fulfilled' ? outcome.value : { type: NOTIFICATION_TYPES[i], error: true },
      );
      const anyItems = results.some((r) => 'items' in r);
      if (!anyItems) {
        const firstError = settled.find((o) => o.status === 'rejected');
        throw firstError?.status === 'rejected' ? firstError.reason : new Error('通知加载失败');
      }
      const groups = results.flatMap((r) => ('items' in r ? [r.items] : []));
      return {
        items: mergeNotificationItems(groups),
        cursors: advanceNotificationCursors(cursors, results),
      };
    },
    getNextPageParam: (lastPage) => (hasMoreNotifications(lastPage.cursors) ? lastPage.cursors : undefined),
  });

  const items = useMemo(
    () => mergeNotificationItems((query.data?.pages ?? []).map((page) => page.items)),
    [query.data],
  );

  // Returning to this tab should show fresh notifications and a fresh badge
  // without waiting for the minute poll.
  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      qc.invalidateQueries({ queryKey: ['unread'] });
      // Skip the list refetch when it was just loaded (first mount, quick
      // tab hop); refetching an infinite query replays every loaded page.
      const updatedAt = qc.getQueryState(['notifications', false])?.dataUpdatedAt ?? 0;
      if (Date.now() - updatedAt > 60_000) {
        qc.invalidateQueries({ queryKey: ['notifications'] });
      }
    }, [token, qc]),
  );

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['unread'] });
  };

  const openNotification = async (n: Notification) => {
    const source = parseSource(n);
    try {
      if (!n.hasRead) {
        await api.putNotificationRead(n, authOpts(token));
        refreshAll();
      }
    } catch {
      // navigation still proceeds
    }
    if (source.kind === 'thread') {
      const threadId = source.thread.model?.id;
      const floor = n.targetId?.value;
      if (threadId) router.push(`/thread/${threadId}${floor && floor !== '0' ? `?floor=${floor}` : ''}`);
    } else if (source.kind === 'post') {
      const threadId = source.post.threadId;
      const floor = source.post.floor;
      if (threadId) router.push(`/thread/${threadId}${floor ? `?floor=${floor}` : ''}`);
    } else if (source.kind === 'system') {
      const threadId = source.message.fromThreadId?.value;
      if (threadId && threadId !== '0') router.push(`/thread/${threadId}`);
    } else {
      toast.show(source.reason);
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      await api.putAllNotificationRead(authOpts(token));
      refreshAll();
      toast.show('已全部标为已读');
      setMarkAllOpen(false);
    } catch (err) {
      toast.show(`操作失败：${errorMessage(err)}`);
    } finally {
      setMarkingAll(false);
    }
  };

  const renderItem = ({ item }: { item: Notification }) => {
    const source = parseSource(item);
    const timeText = formatShortTime(fieldTimeToMs(item.lastUpdateAt));
    const isSystem = (item.type ?? 0) === NotificationType.SYSTEM;
    let title = '通知';
    let preview = item.message || '';
    if (source.kind === 'thread') {
      title = source.thread.title || '主题';
      preview = source.thread.preview || source.thread.content || item.message || '';
    } else if (source.kind === 'post') {
      title = source.post.thread?.title || `主题 #${source.post.threadId ?? ''}`;
      preview = source.post.preview || source.post.content || item.message || '';
    } else if (source.kind === 'system') {
      title = source.message.title || '系统消息';
      preview = source.message.body || item.message || '';
    } else {
      preview = source.reason;
    }
    const count = Number(item.count || '1');
    const floor = item.targetId?.value;
    const metaParts = [item.message || '', count > 1 ? `${count} 条` : ''].filter(Boolean);
    return (
      <Pressable
        onPress={() => openNotification(item)}
        style={({ pressed }) => [
          styles.row,
          { borderBottomColor: colors.separator, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Ionicons name={isSystem ? 'megaphone-outline' : 'chatbubble-ellipses-outline'} size={20} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text
              style={[styles.title, { color: colors.text, fontWeight: item.hasRead ? '400' : '600', flex: 1 }]}
              numberOfLines={1}
            >
              {title}
            </Text>
            <Text style={[styles.time, { color: colors.textMuted }]}>{timeText}</Text>
          </View>
          <Text style={[styles.preview, { color: colors.textSecondary }]} numberOfLines={2}>
            {preview}
          </Text>
          <View style={styles.metaRow}>
            <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
              {metaParts.join(' · ')}
            </Text>
            {floor && floor !== '0' ? (
              <Text style={[styles.floorLink, { color: colors.primary }]}>查看第 {floor} 楼</Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Pressable onPress={() => setMarkAllOpen(true)} style={styles.markAll} hitSlop={6}>
        <Text style={[styles.markAllText, { color: colors.primary }]}>全部已读</Text>
      </Pressable>
      {query.isPending ? (
        <Loading label="加载中…" />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, index) => item.model?.id ?? `n-${index}`}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching && !query.isFetchingNextPage}
              onRefresh={() => query.refetch()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={<EmptyState title="没有通知" />}
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <Loading />
            ) : !query.hasNextPage && items.length > 0 ? (
              <View style={styles.footer}>
                <Text style={[styles.footerText, { color: colors.textMuted }]}>暂无更多</Text>
              </View>
            ) : null
          }
        />
      )}
      <ConfirmDialog
        visible={markAllOpen}
        title="全部标为已读？"
        message="所有未读通知都会变为已读。"
        confirmLabel="全部已读"
        loading={markingAll}
        onConfirm={markAllRead}
        onCancel={() => setMarkAllOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  markAll: { alignSelf: 'flex-end', paddingHorizontal: 16, paddingVertical: 10 },
  markAllText: { fontSize: 13, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 14 },
  time: { fontSize: 12 },
  preview: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, gap: 8 },
  meta: { fontSize: 11, flex: 1 },
  floorLink: { fontSize: 11, fontWeight: '600' },
  footer: { paddingVertical: 20, alignItems: 'center' },
  footerText: { fontSize: 12 },
});
