import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../src/api/client';
import { Card } from '../src/components/Card';
import { Screen } from '../src/components/Screen';
import { EmptyState, ErrorState, Loading } from '../src/components/StateViews';
import { useBrowsableTags, useCategories } from '../src/hooks/queries';
import { useTheme } from '../src/store/prefs';

export default function BoardsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const categories = useCategories();
  const tags = useBrowsableTags();

  return (
    <Screen>
      {categories.isPending || tags.isPending ? (
        <Loading label="加载中…" />
      ) : categories.isError ? (
        <ErrorState message={errorMessage(categories.error)} onRetry={() => categories.refetch()} />
      ) : (
        <>
          <Text style={[styles.section, { color: colors.textSecondary }]}>板块</Text>
          {(categories.data ?? []).length === 0 ? (
            <EmptyState title="暂无板块" />
          ) : (
            <View style={styles.grid}>
              {(categories.data ?? []).map((cat) => {
                const hiddenInTimeline = cat.hideInTimeline?.value === true;
                return (
                  <Card
                    key={cat.model?.id}
                    style={styles.cell}
                    onPress={() => router.push(`/category/${cat.model?.id}`)}
                  >
                    <View style={styles.cellInner}>
                      <Text style={[styles.cellTitle, { color: colors.text }]}>{cat.name}</Text>
                      {hiddenInTimeline ? (
                        <Text style={[styles.cellHint, { color: colors.textMuted }]}>不在时间线展示</Text>
                      ) : null}
                    </View>
                  </Card>
                );
              })}
            </View>
          )}

          <Text style={[styles.section, { color: colors.textSecondary }]}>标签</Text>
          {(tags.data ?? []).length === 0 ? (
            <EmptyState title="暂无标签" />
          ) : (
            <Card>
              <View style={styles.tagWrap}>
                {(tags.data ?? []).map((tag) => (
                  <Pressable
                    key={tag.model?.id}
                    onPress={() => router.push(`/tag/${tag.model?.id}`)}
                    style={({ pressed }) => [
                      styles.tagChip,
                      { backgroundColor: colors.badgeBg, opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Text style={[styles.tagText, { color: colors.badgeText }]}>#{tag.name}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%' },
  cellInner: { padding: 14 },
  cellTitle: { fontSize: 15, fontWeight: '600' },
  cellHint: { fontSize: 11, marginTop: 4 },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 },
  tagChip: { borderRadius: 5, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontSize: 13, fontWeight: '600' },
});
