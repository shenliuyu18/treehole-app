import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { IdentityType, type Post, type Thread } from '../grpc/types';
import { findCipherCandidates, findPublicKeyBlocks } from '../rsa/crypto';
import { postDisplay } from '../rules/fold';
import type { DisplayPrefs } from '../rules/prefs';
import { useTheme } from '../store/prefs';
import { formatShortTime, tsToMs } from '../utils/format';
import { ActionIcon } from './ActionIcon';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { Card } from './Card';
import { MarkdownView } from './MarkdownView';

export interface RsaHintParams {
  cipher?: string;
  publicKey?: string;
}

interface PostItemProps {
  post: Post;
  thread: Thread;
  prefs?: DisplayPrefs | null;
  onReply: (post: Post) => void;
  onRate: (post: Post, click: 'like' | 'hate') => void;
  onAppreciate: (post: Post) => void;
  onReport: (post: Post) => void;
  onDelete: (post: Post) => void;
  onCopyLink: (post: Post) => void;
  onJumpToFloor?: (floor: string) => void;
  onOpenRsa: (params: RsaHintParams) => void;
  highlighted?: boolean;
  // Guest preview: hide every write/interaction affordance (appreciate,
  // reply, rate, report, delete, RSA entry); only copy-link remains.
  readOnly?: boolean;
}

export function PostItem({
  post,
  thread,
  prefs,
  onReply,
  onRate,
  onAppreciate,
  onReport,
  onDelete,
  onCopyLink,
  onJumpToFloor,
  onOpenRsa,
  highlighted,
  readOnly,
}: PostItemProps) {
  const { colors } = useTheme();
  const [revealed, setRevealed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const display = postDisplay(post, prefs);
  const code = post.identityCode || post.identity?.code || '匿名';
  const isOwner = !!post.identityCode && post.identityCode === thread.identityCode;
  const isAlice = isOwner && thread.isAlice?.value === true;
  const isAdmin = post.identity?.type === IdentityType.ADMIN;
  const timeMs = tsToMs(post.model?.createdAt);
  const disableHate = thread.disableHate?.value === true;

  if (display.kind === 'hidden') {
    return (
      <Card style={styles.noticeCard}>
        <View style={styles.noticeRow}>
          <Text style={[styles.noticeText, { color: colors.textMuted }]}>
            {post.floor ? `${post.floor} 楼 · ` : ''}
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
          <Text style={[styles.noticeText, { color: colors.textSecondary }]} numberOfLines={2}>
            {post.floor ? `${post.floor} 楼 · ` : ''}
            {display.reason}
          </Text>
          <Pressable onPress={() => setRevealed(true)} hitSlop={8}>
            <Text style={[styles.reveal, { color: colors.primary }]}>仍要查看</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  const content = post.content || post.preview || '';
  const ciphers = findCipherCandidates(content);
  const publicKeys = findPublicKeyBlocks(content);

  return (
    <Card style={[styles.card, highlighted ? { borderColor: colors.primary, borderWidth: 1.5 } : null]}>
      <View style={styles.inner}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Avatar code={code} isAlice={isAlice} size={36} />
            <View style={styles.nameWrap}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {code}
              </Text>
              {isOwner ? <Badge>楼主</Badge> : null}
              {!isOwner && isAdmin ? <Badge>管理员</Badge> : null}
            </View>
          </View>
          <Text style={[styles.time, { color: colors.textMuted }]}>{formatShortTime(timeMs)}</Text>
        </View>

        {post.replyToFloor?.value || post.replyToIdentityCode?.value || post.replyToPost ? (
          <Pressable
            style={[styles.quote, { backgroundColor: colors.inputBg }]}
            disabled={!onJumpToFloor || !(post.replyToFloor?.value ?? post.replyToPost?.floor)}
            onPress={() => {
              const f = post.replyToFloor?.value ?? post.replyToPost?.floor;
              if (f) onJumpToFloor?.(String(f));
            }}
          >
            <Text style={[styles.quoteTitle, { color: colors.textSecondary }]} numberOfLines={1}>
              回复 #{post.replyToFloor?.value ?? post.replyToPost?.floor ?? '?'}
              {post.replyToIdentityCode?.value || post.replyToPost?.identityCode
                ? ` @${post.replyToIdentityCode?.value || post.replyToPost?.identityCode}`
                : ''}
              ：
            </Text>
            <Text style={[styles.quoteBody, { color: colors.textMuted }]} numberOfLines={1}>
              {post.replyToPost?.preview || post.replyToPost?.content || ''}
            </Text>
          </Pressable>
        ) : null}

        <View style={styles.contentWrap}>
          <MarkdownView content={content} />
        </View>

        {!readOnly && ciphers.length > 0 ? (
          <Pressable
            onPress={() => onOpenRsa({ cipher: ciphers[0] })}
            style={[styles.rsaBar, { backgroundColor: colors.badgeBg }]}
          >
            <Ionicons name="lock-closed-outline" size={14} color={colors.primary} />
            <Text style={[styles.rsaText, { color: colors.primary }]}>检测到 {ciphers.length} 段候选密文 · 去解密</Text>
          </Pressable>
        ) : !readOnly && publicKeys.length > 0 ? (
          <Pressable
            onPress={() => onOpenRsa({ publicKey: publicKeys[0] })}
            style={[styles.rsaBar, { backgroundColor: colors.badgeBg }]}
          >
            <Ionicons name="key-outline" size={14} color={colors.primary} />
            <Text style={[styles.rsaText, { color: colors.primary }]}>检测到 RSA 公钥 · 去加密</Text>
          </Pressable>
        ) : null}

        <View style={styles.footerRow}>
          <View style={styles.actions}>
            {readOnly ? null : (
            <ActionIcon
              icon="beer-outline"
              activeIcon="beer"
              value={post.appreciationCount}
              isActive={post.isAppreciated}
              disabled={post.isAppreciated}
              activeColor={colors.beer}
              needConfirm
              confirmText="确定花费 1 个小鱼干感谢层主？"
              onPress={() => onAppreciate(post)}
            />
            )}
            {readOnly ? null : <ActionIcon icon="chatbubble-outline" onPress={() => onReply(post)} />}
            {readOnly ? null : (
            <ActionIcon
              icon="thumbs-up-outline"
              activeIcon="thumbs-up"
              value={post.likeCount}
              isActive={post.isLike}
              disabled={post.isHate}
              activeColor={colors.primary}
              onPress={() => onRate(post, 'like')}
            />
            )}
            {!readOnly && !disableHate ? (
              <ActionIcon
                icon="thumbs-down-outline"
                activeIcon="thumbs-down"
                value={post.hateCount}
                isActive={post.isHate}
                disabled={post.isLike}
                activeColor={colors.textSecondary}
                onPress={() => onRate(post, 'hate')}
              />
            ) : null}
            <ActionIcon icon="ellipsis-horizontal" onPress={() => setMenuOpen((v) => !v)} />
          </View>
          <Text style={[styles.floor, { color: colors.textMuted }]}>{post.floor ? `${post.floor} 楼` : ''}</Text>
        </View>

        {menuOpen ? (
          <View style={[styles.menu, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
            {readOnly ? null : (
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuOpen(false);
                onReport(post);
              }}
            >
              <Ionicons name="flag-outline" size={15} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.text }]}>举报</Text>
            </Pressable>
            )}
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuOpen(false);
                onCopyLink(post);
              }}
            >
              <Ionicons name="link-outline" size={15} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.text }]}>复制本层链接</Text>
            </Pressable>
            {!readOnly && post.canDelete ? (
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setMenuOpen(false);
                  onDelete(post);
                }}
              >
                <Ionicons name="trash-outline" size={15} color={colors.danger} />
                <Text style={[styles.menuText, { color: colors.danger }]}>删除</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 12 },
  inner: { padding: 14 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  nameWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, flexWrap: 'wrap' },
  name: { fontSize: 14, fontWeight: '600' },
  time: { fontSize: 12, marginLeft: 8 },
  quote: { marginTop: 12, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 10 },
  quoteTitle: { fontSize: 12, fontWeight: '600', marginBottom: 3 },
  quoteBody: { fontSize: 12 },
  contentWrap: { marginTop: 12 },
  rsaBar: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, marginTop: 10 },
  rsaText: { fontSize: 12.5, fontWeight: '600' },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  floor: { fontSize: 12 },
  menu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    padding: 6,
    marginTop: 10,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6 },
  menuText: { fontSize: 13, fontWeight: '600' },
  noticeCard: { marginTop: 12 },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  noticeText: { flex: 1, fontSize: 13 },
  reveal: { fontSize: 13, fontWeight: '600' },
});
