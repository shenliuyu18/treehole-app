import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../api/client';
import { isExcludedFromTimeline } from '../rules/fold';
import type { DisplayPrefs } from '../rules/prefs';
import { flattenPages, useThreadFeed, type ThreadFeedKind } from '../hooks/useThreads';
import { useTheme } from '../store/prefs';
import { EmptyState, ErrorState, Loading } from './StateViews';
import { ThreadCard } from './ThreadCard';

interface ThreadFeedListProps {
  kind: ThreadFeedKind;
  categoryId?: string;
  tagId?: string;
  prefs?: DisplayPrefs;
  emptyTitle?: string;
  header?: React.ReactElement | null;
  filterExcluded?: boolean;
}

export function ThreadFeedList({ kind, categoryId, tagId, prefs, emptyTitle = '还没有帖子', header, filterExcluded }: ThreadFeedListProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const feed = useThreadFeed(kind, { categoryId, tagId });
  const threads = useMemo(() => {
    const all = flattenPages(feed.data?.pages);
    return filterExcluded && prefs ? all.filter((t) => !isExcludedFromTimeline(t, prefs)) : all;
  }, [feed.data, prefs, filterExcluded]);

  if (feed.isPending) return <Loading label="加载中…" />;
  if (feed.isError) return <ErrorState message={errorMessage(feed.error)} onRetry={() => feed.refetch()} />;

  return (
    <FlatList
      data={threads}
      keyExtractor={(item, index) => item.model?.id ?? `t-${index}`}
      renderItem={({ item }) => (
        <ThreadCard thread={item} prefs={prefs} onPress={() => router.push(`/thread/${item.model?.id}`)} />
      )}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={feed.isRefetching && !feed.isFetchingNextPage}
          onRefresh={() => feed.refetch()}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      onEndReached={() => {
        if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
      }}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={header ?? null}
      ListEmptyComponent={<EmptyState title={emptyTitle} />}
      ListFooterComponent={
        feed.isFetchingNextPage ? (
          <Loading />
        ) : !feed.hasNextPage && threads.length > 0 ? (
          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: colors.textMuted }]}>没有更多了</Text>
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 32 },
  footer: { paddingVertical: 20, alignItems: 'center' },
  footerText: { fontSize: 12 },
});
