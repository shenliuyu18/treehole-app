import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { api, authOpts, errorMessage } from '../../src/api/client';
import { Card } from '../../src/components/Card';
import { EmptyState, ErrorState, Loading } from '../../src/components/StateViews';
import { ThreadFeedList } from '../../src/components/ThreadFeedList';
import type { Post } from '../../src/grpc/types';
import { useDisplayPrefs, useToken } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';
import { formatCount, formatShortTime, tsToMs } from '../../src/utils/format';

const PAGE_SIZE = 20;

function MyPostsList() {
  const { colors } = useTheme();
  const token = useToken();
  const router = useRouter();

  const query = useInfiniteQuery({
    queryKey: ['my-posts'],
    enabled: !!token,
    initialPageParam: '0',
    queryFn: async ({ pageParam, signal }) => {
      const res = await api.getUserPosts({ last: pageParam, size: PAGE_SIZE }, authOpts(token, signal));
      const posts = res.posts ?? [];
      const next = posts.length < PAGE_SIZE ? undefined : String(Number(pageParam) + posts.length);
      return { posts, next };
    },
    getNextPageParam: (lastPage) => lastPage.next,
  });

  const posts = useMemo(() => {
    const seen = new Set<string>();
    const out: Post[] = [];
    for (const page of query.data?.pages ?? []) {
      for (const p of page.posts) {
        const id = p.model?.id;
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        out.push(p);
      }
    }
    return out;
  }, [query.data]);

  if (query.isPending) return <Loading label="加载中…" />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />;

  return (
    <FlatList
      data={posts}
      keyExtractor={(item, index) => item.model?.id ?? `mp-${index}`}
      contentContainerStyle={styles.listContent}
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
      ListEmptyComponent={<EmptyState title="这里还什么都没有" />}
      ListFooterComponent={query.isFetchingNextPage ? <Loading /> : null}
      renderItem={({ item }) => (
        <Card
          style={{ marginBottom: 10 }}
          onPress={() => router.push(`/thread/${item.threadId}${item.floor ? `?floor=${item.floor}` : ''}`)}
        >
          <View style={styles.postInner}>
            <View style={styles.postHeader}>
              <Ionicons name="chatbubble-outline" size={14} color={colors.primary} />
              <Text style={[styles.postTitle, { color: colors.text }]} numberOfLines={1}>
                {item.thread?.title || `主题 #${item.threadId}`}
              </Text>
              <Text style={[styles.postTime, { color: colors.textMuted }]}>{formatShortTime(tsToMs(item.model?.createdAt))}</Text>
            </View>
            <Text style={[styles.postContent, { color: colors.textSecondary }]} numberOfLines={3}>
              {item.content || item.preview || ''}
            </Text>
            <Text style={[styles.postMeta, { color: colors.textMuted }]}>
              {item.floor ? `${item.floor} 楼 · ` : ''}赞 {formatCount(item.likeCount)} · 踩 {formatCount(item.hateCount)}
            </Text>
          </View>
        </Card>
      )}
    />
  );
}

export default function MyListScreen() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const key = String(type ?? '');
  const prefs = useDisplayPrefs();
  const { colors } = useTheme();

  if (key === 'posts') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <MyPostsList />
      </View>
    );
  }

  const kind = key === 'threads' ? 'user' : key === 'participate' ? 'participate' : key === 'favorites' ? 'favorites' : '';
  if (!kind) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <EmptyState title="页面不存在" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ThreadFeedList kind={kind} prefs={prefs} emptyTitle="这里还什么都没有" />
    </View>
  );
}

const styles = StyleSheet.create({
  listContent: { padding: 12, paddingBottom: 32 },
  postInner: { padding: 14 },
  postHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  postTitle: { flex: 1, fontSize: 14, fontWeight: '600' },
  postTime: { fontSize: 12 },
  postContent: { fontSize: 13, lineHeight: 19, marginTop: 8 },
  postMeta: { fontSize: 11, marginTop: 8 },
});
