import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Thread } from '../grpc/types';
import { threadDisplay } from '../rules/fold';
import type { DisplayPrefs } from '../rules/prefs';
import { useTheme } from '../store/prefs';
import { fieldTimeToMs, formatShortTime, formatThreadId } from '../utils/format';
import { highlightSegments } from '../utils/search';
import { Badge } from './Badge';
import { Card } from './Card';

interface ThreadCardProps {
  thread: Thread;
  onPress?: () => void;
  prefs?: DisplayPrefs | null;
  showCategory?: boolean;
  /** Keyword to highlight in title/preview (local search). */
  highlight?: string;
}

function Stat({ icon, value, color }: { icon: keyof typeof Ionicons.glyphMap; value?: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={13} color={color} />
      <Text style={[styles.statText, { color }]}>{value ?? '0'}</Text>
    </View>
  );
}

function Highlighted({ text, keyword, hitColor }: { text: string; keyword?: string; hitColor: string }) {
  if (!keyword) return <>{text}</>;
  return (
    <>
      {highlightSegments(text, keyword).map((seg, i) =>
        seg.hit ? (
          <Text key={i} style={{ color: hitColor, fontWeight: '700' }}>{seg.text}</Text>
        ) : (
          <Text key={i}>{seg.text}</Text>
        ),
      )}
    </>
  );
}

export function ThreadCard({ thread, onPress, prefs, highlight }: ThreadCardProps) {
  const { colors } = useTheme();
  const [revealed, setRevealed] = useState(false);
  const display = threadDisplay(thread, prefs);
  const id = thread.model?.id;

  if (display.kind === 'hidden') {
    return (
      <Card style={styles.noticeCard}>
        <View style={styles.noticeRow}>
          <Ionicons name="eye-off-outline" size={15} color={colors.textMuted} />
          <Text style={[styles.noticeText, { color: colors.textMuted }]} numberOfLines={2}>
            {display.reason}
          </Text>
        </View>
      </Card>
    );
  }

  if (display.kind === 'collapsed' && !revealed) {
    return (
      <Card style={styles.noticeCard}>
        <View style={styles.noticeRow}>
          <Ionicons name="chevron-down-circle-outline" size={15} color={colors.textMuted} />
          <Text style={[styles.noticeText, { color: colors.textSecondary }]} numberOfLines={2}>
            {display.reason}
          </Text>
          <Pressable onPress={() => setRevealed(true)} hitSlop={8}>
            <Text style={[styles.reveal, { color: colors.primary }]}>仍要查看</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  const dimmed = prefs?.dimRead && thread.hasRead;
  const timeMs = fieldTimeToMs(thread.lastReplyAt);
  const preview = thread.preview || thread.content || '';

  return (
    <Card style={[{ marginBottom: 10 }, dimmed ? { opacity: 0.55 } : null]} onPress={onPress}>
      <View style={styles.inner}>
        <View style={styles.metaRow}>
          <Badge>{formatThreadId(id)}</Badge>
          <Text style={[styles.time, { color: colors.textMuted }]}>{formatShortTime(timeMs)}</Text>
        </View>

        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            <Highlighted text={thread.title || formatThreadId(id)} keyword={highlight} hitColor={colors.primary} />
          </Text>
          {thread.isTop ? <MaterialCommunityIcons name="pin" size={16} color={colors.textMuted} /> : null}
        </View>

        {preview ? (
          <Text style={[styles.preview, { color: colors.textSecondary }]} numberOfLines={2}>
            <Highlighted text={preview} keyword={highlight} hitColor={colors.primary} />
          </Text>
        ) : null}

        <View style={styles.footerRow}>
          <View style={styles.badgeWrap}>
            {thread.category?.name ? <Badge>{thread.category.name}</Badge> : null}
            {(thread.tags ?? []).map((tag) => (
              <Badge key={tag.model?.id ?? tag.name} bg={colors.primary} color="#ffffff">
                #{tag.name}
              </Badge>
            ))}
          </View>
          <View style={styles.stats}>
            <Stat icon="eye-outline" value={thread.viewCount} color={colors.textMuted} />
            <Stat icon="thumbs-up-outline" value={thread.likeCount} color={colors.textMuted} />
            <Stat icon="chatbubble-outline" value={thread.replyCount} color={colors.textMuted} />
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  inner: { padding: 12 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontSize: 11 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 8,
    marginBottom: 4,
    gap: 8,
  },
  title: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  preview: { fontSize: 13, lineHeight: 19 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  badgeWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, flexWrap: 'wrap' },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 8 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  statText: { fontSize: 11 },
  noticeCard: { marginBottom: 10 },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  noticeText: { flex: 1, fontSize: 13 },
  reveal: { fontSize: 13, fontWeight: '600' },
});
