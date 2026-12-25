import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, authOpts } from '../../src/api/client';
import { KeyboardAvoider } from '../../src/components/KeyboardAvoider';
import { EmptyState, Loading } from '../../src/components/StateViews';
import { ThreadCard } from '../../src/components/ThreadCard';
import type { Thread } from '../../src/grpc/types';
import { useDisplayPrefs, useGuest, useToken } from '../../src/hooks/queries';
import { useLocalSearch } from '../../src/hooks/useLocalSearch';
import { useTheme } from '../../src/store/prefs';
import { formatShortTime } from '../../src/utils/format';
import { parseThreadJump, type ThreadJump } from '../../src/utils/search';

const PAGE_SIZE = 20;

export default function SearchScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const token = useToken();
  const guest = useGuest();
  const prefs = useDisplayPrefs();
  const [input, setInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [jump, setJump] = useState<ThreadJump | null>(null);
  const [runId, setRunId] = useState(0);
  const [focused, setFocused] = useState(true);
  // Leaving the screen stops an in-flight scan batch; refocus resumes it.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // Official SearchThreads first (logged-in only): if the backend ever
  // recovers, keyword search uses it automatically. On error we fall back
  // to the local scan below. Guests go straight to local scan.
  const query = useInfiniteQuery({
    queryKey: ['search', keyword, runId],
    enabled: !!token && !!keyword,
    retry: false,
    initialPageParam: '0',
    queryFn: async ({ pageParam, signal }) => {
      const offset = Number(pageParam);
      const res = await api.searchThreads({ keyword, pageSize: PAGE_SIZE, offset }, authOpts(token, signal));
      const threads = res.threads ?? [];
      return { threads, next: threads.length < PAGE_SIZE ? undefined : String(offset + threads.length) };
    },
    getNextPageParam: (lastPage) => lastPage.next,
  });

  const officialFailed = !!token && !!keyword && query.isError;
  const localActive = !!keyword && (guest || officialFailed);
  const local = useLocalSearch(keyword, localActive, !focused);

  const officialThreads = useMemo(() => {
    const seen = new Set<string>();
    const out: Thread[] = [];
    for (const page of query.data?.pages ?? []) {
      for (const t of page.threads) {
        const id = t.model?.id;
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        out.push(t);
      }
    }
    return out;
  }, [query.data]);

  const jumpQuery = useQuery({
    queryKey: ['search-jump', jump?.threadId ?? ''],
    enabled: (!!token || guest) && !!jump,
    retry: false,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      if (!jump) throw new Error('missing thread id');
      return api.getThread(jump.threadId, { ...authOpts(token, signal), shouldStatistic: false });
    },
  });

  const submit = () => {
    const next = input.trim();
    if (!next) return;
    const target = parseThreadJump(next);
    if (target) {
      setKeyword('');
      setJump(target);
      return;
    }
    setJump(null);
    setKeyword(next);
    setRunId((n) => n + 1);
  };

  const clear = () => {
    setInput('');
    setKeyword('');
    setJump(null);
  };

  const localHeader = (
    <View style={styles.scanBar}>
      {local.status === 'scanning' ? <ActivityIndicator size="small" color={colors.primary} /> : null}
      <Text style={[styles.scanText, { color: colors.textMuted }]}>
        {local.status === 'scanning'
          ? `本地搜索中…已扫描 ${local.scanned} 条${local.oldestMs ? `（至 ${formatShortTime(local.oldestMs)}）` : ''}`
          : local.status === 'limit'
            ? `已扫描最近 ${local.scanned} 条${local.oldestMs ? `（至 ${formatShortTime(local.oldestMs)}）` : ''}，更早的帖子不在搜索范围内`
            : local.status === 'error'
              ? `本地搜索中断：${local.error ?? ''}（已扫描 ${local.scanned} 条）`
              : local.status === 'paused'
                ? `已扫描 ${local.scanned} 条${local.oldestMs ? `（至 ${formatShortTime(local.oldestMs)}）` : ''}，滑到底继续搜索`
                : `已扫描 ${local.scanned} 条${local.oldestMs ? `（至 ${formatShortTime(local.oldestMs)}）` : ''}，没有更多了`}
      </Text>
    </View>
  );

  return (
    <KeyboardAvoider style={{ flex: 1, backgroundColor: colors.bg }} androidBottomOffset={56}>
      <View style={[styles.searchBarWrap, { borderBottomColor: colors.separator }]}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            value={input}
            onChangeText={setInput}
            placeholder="关键词 / #编号 / 帖子链接"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            onSubmitEditing={submit}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {input ? (
            <Pressable onPress={clear} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {jump ? (
        jumpQuery.isPending ? (
          <Loading label="查找中…" />
        ) : jumpQuery.isError || !jumpQuery.data?.model?.id ? (
          <EmptyState title={`没有找到 #${jump.threadId} 主题`} />
        ) : (
          <View style={styles.jumpWrap}>
            <ThreadCard
              thread={jumpQuery.data}
              prefs={prefs}
              onPress={() =>
                router.push(`/thread/${jump.threadId}${jump.floor !== undefined ? `?floor=${jump.floor}` : ''}`)
              }
            />
          </View>
        )
      ) : !keyword ? (
        <EmptyState title="输入关键词搜索帖子" />
      ) : localActive ? (
        <FlatList
          data={local.matches}
          keyExtractor={(item, index) => item.model?.id ?? `s-${index}`}
          renderItem={({ item }) => (
            <ThreadCard
              thread={item}
              prefs={prefs}
              highlight={keyword}
              onPress={() => router.push(`/thread/${item.model?.id}`)}
            />
          )}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          onEndReached={() => {
            if (local.hasMore) local.loadMore();
          }}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={localHeader}
          ListEmptyComponent={
            local.status === 'scanning' ? null : <EmptyState title="扫描范围内没有找到相关帖子" />
          }
          ListFooterComponent={
            local.status === 'scanning' ? (
              <Loading label="继续搜索中…" />
            ) : local.status === 'error' ? (
              <Pressable style={styles.moreBtn} onPress={local.loadMore}>
                <Text style={[styles.moreText, { color: colors.primary }]}>重试继续搜索</Text>
              </Pressable>
            ) : local.hasMore ? (
              <Pressable style={styles.moreBtn} onPress={local.loadMore}>
                <Text style={[styles.moreText, { color: colors.primary }]}>继续搜索</Text>
              </Pressable>
            ) : local.matches.length > 0 ? (
              <View style={styles.footer}>
                <Text style={[styles.footerText, { color: colors.textMuted }]}>没有更多了</Text>
              </View>
            ) : null
          }
        />
      ) : query.isPending ? (
        <Loading label="搜索中…" />
      ) : (
        <FlatList
          data={officialThreads}
          keyExtractor={(item, index) => item.model?.id ?? `s-${index}`}
          renderItem={({ item }) => (
            <ThreadCard thread={item} prefs={prefs} onPress={() => router.push(`/thread/${item.model?.id}`)} />
          )}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={<EmptyState title="没有找到相关帖子" />}
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <Loading />
            ) : !query.hasNextPage && officialThreads.length > 0 ? (
              <View style={styles.footer}>
                <Text style={[styles.footerText, { color: colors.textMuted }]}>没有更多了</Text>
              </View>
            ) : null
          }
        />
      )}
    </KeyboardAvoider>
  );
}

const styles = StyleSheet.create({
  searchBarWrap: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 9 },
  listContent: { padding: 12, paddingBottom: 32 },
  jumpWrap: { padding: 12 },
  footer: { paddingVertical: 20, alignItems: 'center' },
  footerText: { fontSize: 12 },
  moreBtn: { paddingVertical: 16, alignItems: 'center' },
  moreText: { fontSize: 14, fontWeight: '600' },
  scanBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 10 },
  scanText: { flex: 1, fontSize: 12, lineHeight: 17 },
});
