import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, authOpts, errorMessage } from '../../src/api/client';
import { EmptyState, ErrorState, Loading } from '../../src/components/StateViews';
import { ThreadCard } from '../../src/components/ThreadCard';
import type { Thread } from '../../src/grpc/types';
import { useDisplayPrefs, useToken } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';
import { parseThreadJump, type ThreadJump } from '../../src/utils/search';

const PAGE_SIZE = 20;

export default function SearchScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const token = useToken();
  const prefs = useDisplayPrefs();
  const [input, setInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [jump, setJump] = useState<ThreadJump | null>(null);

  const query = useInfiniteQuery({
    queryKey: ['search', keyword],
    enabled: !!token && !!keyword,
    initialPageParam: '0',
    queryFn: async ({ pageParam, signal }) => {
      const offset = Number(pageParam);
      const res = await api.searchThreads({ keyword, pageSize: PAGE_SIZE, offset }, authOpts(token, signal));
      const threads = res.threads ?? [];
      return { threads, next: threads.length < PAGE_SIZE ? undefined : String(offset + threads.length) };
    },
    getNextPageParam: (lastPage) => lastPage.next,
  });

  const jumpQuery = useQuery({
    queryKey: ['search-jump', jump?.threadId ?? ''],
    enabled: !!token && !!jump,
    retry: false,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      if (!jump) throw new Error('missing thread id');
      return api.getThread(jump.threadId, { ...authOpts(token, signal), shouldStatistic: false });
    },
  });

  const threads = useMemo(() => {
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
    if (next === keyword) query.refetch();
    else setKeyword(next);
  };

  const clear = () => {
    setInput('');
    setKeyword('');
    setJump(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.searchBarWrap, { borderBottomColor: colors.separator }]}>
        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            value={input}
            onChangeText={setInput}
            placeholder="搜索帖子"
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
      ) : query.isPending ? (
        <Loading label="搜索中…" />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (
        <FlatList
          data={threads}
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
            ) : !query.hasNextPage && threads.length > 0 ? (
              <View style={styles.footer}>
                <Text style={[styles.footerText, { color: colors.textMuted }]}>没有更多了</Text>
              </View>
            ) : null
          }
        />
      )}
    </View>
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
});
