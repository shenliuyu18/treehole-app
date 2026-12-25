import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, authOpts, errorMessage } from '../../src/api/client';
import { ActionIcon } from '../../src/components/ActionIcon';
import { Avatar } from '../../src/components/Avatar';
import { Badge } from '../../src/components/Badge';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ConfirmDialog } from '../../src/components/Dialog';
import { KeyboardAvoider } from '../../src/components/KeyboardAvoider';
import { MarkdownView } from '../../src/components/MarkdownView';
import { PostItem } from '../../src/components/PostItem';
import { ReplyBar } from '../../src/components/ReplyBar';
import { SubscribeDialog } from '../../src/components/SubscribeDialog';
import { EmptyState, ErrorState, Loading } from '../../src/components/StateViews';
import { useToast } from '../../src/components/Toast';
import { ReportTarget, Sort, type Post, type Thread } from '../../src/grpc/types';
import { useDisplayPrefs, useGuest, useModeKey, useProfile, useToken } from '../../src/hooks/queries';
import { flattenPostPages, useThreadPosts } from '../../src/hooks/useThreadPosts';
import { planRateChange, rateStateOf, rateValue, threadDisplay } from '../../src/rules/fold';
import { useTheme } from '../../src/store/prefs';
import { formatShortTime, formatThreadId, tsToMs } from '../../src/utils/format';
import { parseReadPositions, resumeFloor, updateReadPosition } from '../../src/utils/readPosition';

const READ_POS_KEY = 'treehole.read-positions';

type DialogState =
  | { kind: 'appreciateThread' }
  | { kind: 'appreciatePost'; post: Post }
  | { kind: 'deleteThread' }
  | { kind: 'deletePost'; post: Post }
  | { kind: 'reportThread' }
  | { kind: 'reportPost'; post: Post }
  | null;

const SHARE_BASE = 'https://treehole.jovianix.com';

export default function ThreadScreen() {
  const params = useLocalSearchParams<{ id: string; floor?: string }>();
  const threadId = String(params.id ?? '');
  const initialFloor = params.floor ? String(params.floor) : '';
  const token = useToken();
  const guest = useGuest();
  const mode = useModeKey();
  const prefs = useDisplayPrefs();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const profile = useProfile();
  const identities = useMemo(
    () => (profile.data?.identities ?? []).filter((i) => (i.status ?? 0) === 0),
    [profile.data?.identities],
  );
  const activeIdentity = identities.find((i) => i.isActive)?.code ?? identities[0]?.code ?? '';
  const [identityCode, setIdentityCode] = useState('');
  const chosenIdentity = identityCode || activeIdentity;

  const [sort, setSort] = useState<number>(Sort.ASC);
  const [onlyAuthor, setOnlyAuthor] = useState(false);
  const [targetFloor, setTargetFloor] = useState(initialFloor);
  const [highlightFloor, setHighlightFloor] = useState(initialFloor);
  const [jumpInput, setJumpInput] = useState('');
  const [replyTo, setReplyTo] = useState<Post | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [subscribeOpen, setSubscribeOpen] = useState(false);
  const [subMention, setSubMention] = useState(false);
  const [subPost, setSubPost] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const listRef = useRef<FlatList<Post>>(null);
  const scrolledForFloor = useRef('');
  const readPosRef = useRef<Record<string, string>>({});
  const [resumedFloor, setResumedFloor] = useState('');

  // Resume reading position when opened without an explicit floor target.
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(READ_POS_KEY)
      .then((raw) => {
        if (cancelled) return;
        readPosRef.current = parseReadPositions(raw);
        if (!initialFloor) {
          const floor = resumeFloor(readPosRef.current, threadId);
          if (floor) {
            setResumedFloor(floor);
            setTargetFloor(floor);
            setHighlightFloor(floor);
          }
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  const recordReadFloor = useCallback((floor?: string) => {
    if (!floor) return;
    const next = updateReadPosition(readPosRef.current, threadId, floor);
    if (next === readPosRef.current) return;
    readPosRef.current = next;
    AsyncStorage.setItem(READ_POS_KEY, JSON.stringify(next)).catch(() => {});
  }, [threadId]);

  const threadQuery = useQuery({
    queryKey: ['thread', mode, threadId],
    // Guests must not count toward view statistics (the proxy also rewrites
    // this server-side as a backstop).
    queryFn: async ({ signal }) =>
      api.getThread(threadId, { ...authOpts(token, signal), shouldStatistic: !guest }),
    enabled: (!!token || guest) && !!threadId,
  });
  const thread = threadQuery.data;

  const postsQuery = useThreadPosts(threadId, { sort, onlyAuthor, targetFloor });
  const posts = useMemo(() => flattenPostPages(postsQuery.data?.pages, sort), [postsQuery.data, sort]);

  const subscribeQuery = useQuery({
    queryKey: ['subscribe', threadId],
    queryFn: async () => api.getSubscribe(threadId, authOpts(token)),
    enabled: !!token && !!threadId,
  });

  useEffect(() => {
    setSubMention(subscribeQuery.data?.subscribeMention?.value === true);
    setSubPost(subscribeQuery.data?.subscribePost?.value === true);
  }, [subscribeQuery.data, subscribeQuery.dataUpdatedAt]);

  const updateThreadCache = useCallback(
    (patch: Thread) => {
      qc.setQueryData(['thread', mode, threadId], (old: Thread | undefined) => (old ? { ...old, ...patch } : patch));
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
    [qc, mode, threadId],
  );

  const updatePostCache = useCallback(
    (next: Post) => {
      const id = next.model?.id;
      if (!id) return;
      qc.setQueriesData({ queryKey: ['thread-posts', mode, threadId] }, (old: unknown) => {
        const data = old as { pages?: { items: Post[]; nextCursor: string }[] } | undefined;
        if (!data?.pages) return old;
        return {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => (item.model?.id === id ? { ...item, ...next } : item)),
          })),
        };
      });
    },
    [qc, mode, threadId],
  );

  useEffect(() => {
    if (!highlightFloor) return;
    const index = posts.findIndex((p) => p.floor === highlightFloor);
    if (index < 0) return;
    if (scrolledForFloor.current === highlightFloor) return;
    scrolledForFloor.current = highlightFloor;
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({ index, viewPosition: 0.2, animated: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [posts, highlightFloor]);

  useEffect(() => {
    if (!highlightFloor) return;
    const clear = setTimeout(() => {
      setHighlightFloor('');
      scrolledForFloor.current = '';
    }, 3200);
    return () => clearTimeout(clear);
  }, [highlightFloor]);

  const handleRateThread = async (click: 'like' | 'hate') => {
    if (!thread) return;
    const plan = planRateChange(rateStateOf(thread), click);
    try {
      if (plan.cancelFirst) {
        const cleared = await api.rateThread({ id: threadId, type: rateValue('none') }, authOpts(token));
        updateThreadCache(cleared);
      }
      try {
        const res = await api.rateThread({ id: threadId, type: rateValue(plan.next) }, authOpts(token));
        updateThreadCache(res);
      } catch (err) {
        if (plan.cancelFirst) {
          toast.show('原赞踩已取消，新状态提交未确认。请先读取当前状态。');
          threadQuery.refetch();
          return;
        }
        throw err;
      }
    } catch (err) {
      toast.show(`操作失败：${errorMessage(err)}`);
    }
  };

  const handleRatePost = async (post: Post, click: 'like' | 'hate') => {
    const postId = post.model?.id;
    if (!postId) return;
    const plan = planRateChange(rateStateOf(post), click);
    try {
      if (plan.cancelFirst) {
        const cleared = await api.ratePost({ id: postId, type: rateValue('none') }, authOpts(token));
        updatePostCache(cleared);
      }
      try {
        const res = await api.ratePost({ id: postId, type: rateValue(plan.next) }, authOpts(token));
        updatePostCache(res);
      } catch (err) {
        if (plan.cancelFirst) {
          toast.show('原赞踩已取消，新状态提交未确认。请先读取当前状态。');
          postsQuery.refetch();
          return;
        }
        throw err;
      }
    } catch (err) {
      toast.show(`操作失败：${errorMessage(err)}`);
    }
  };

  const handleFav = async () => {
    if (!thread) return;
    try {
      const res = await api.favThread({ id: threadId, isFav: !thread.isFav }, authOpts(token));
      updateThreadCache(res);
    } catch (err) {
      toast.show(`操作失败：${errorMessage(err)}`);
    }
  };

  const doAppreciateThread = async () => {
    try {
      const res = await api.appreciateThread({ id: threadId, amount: 1 }, authOpts(token));
      updateThreadCache(res);
      qc.invalidateQueries({ queryKey: ['profile'] });
    } catch (err) {
      toast.show(`操作失败：${errorMessage(err)}`);
    }
  };

  const copyLink = async (floor?: string) => {
    const url = `${SHARE_BASE}/thread/${threadId}${floor ? `?floor=${floor}` : ''}`;
    await Clipboard.setStringAsync(url);
    toast.show('已复制链接');
  };

  const confirmDialog = async () => {
    if (!dialog || !token) return;
    setDialogBusy(true);
    try {
      if (dialog.kind === 'appreciateThread') {
        const res = await api.appreciateThread({ id: threadId, amount: 1 }, authOpts(token));
        updateThreadCache(res);
        qc.invalidateQueries({ queryKey: ['profile'] });
        toast.show('感谢成功');
      } else if (dialog.kind === 'appreciatePost') {
        const postId = dialog.post.model?.id ?? '';
        const res = await api.appreciatePost({ id: postId, amount: 1 }, authOpts(token));
        updatePostCache(res);
        qc.invalidateQueries({ queryKey: ['profile'] });
        toast.show('感谢成功');
      } else if (dialog.kind === 'deleteThread') {
        await api.deleteThread(threadId, authOpts(token));
        qc.invalidateQueries({ queryKey: ['feed'] });
        toast.show('已删除');
        setDialog(null);
        if (router.canGoBack()) router.back();
        else router.replace('/');
        return;
      } else if (dialog.kind === 'deletePost') {
        const postId = dialog.post.model?.id ?? '';
        await api.deletePost(postId, authOpts(token));
        postsQuery.refetch();
        threadQuery.refetch();
        toast.show('已删除');
      } else if (dialog.kind === 'reportThread') {
        await api.putReport({ target: ReportTarget.THREAD, targetId: threadId }, authOpts(token));
        toast.show('主题举报已提交。');
      } else if (dialog.kind === 'reportPost') {
        const postId = dialog.post.model?.id ?? '';
        await api.putReport({ target: ReportTarget.POST, targetId: postId }, authOpts(token));
        toast.show('举报已提交。');
      }
      setDialog(null);
    } catch (err) {
      toast.show(`操作失败：${errorMessage(err)}`);
    } finally {
      setDialogBusy(false);
    }
  };

  const saveSubscribe = async () => {
    if (!token) return;
    try {
      const res = await api.putSubscribe({ threadId, subscribeMention: subMention, subscribePost: subPost }, authOpts(token));
      qc.setQueryData(['subscribe', threadId], res);
      setSubscribeOpen(false);
      toast.show(res.subscribeMention?.value || res.subscribePost?.value ? '已订阅' : '已取消订阅');
    } catch (err) {
      toast.show(`操作失败：${errorMessage(err)}`);
    }
  };

  const sendReply = async () => {
    const content = replyText.trim();
    if (!content) {
      toast.show('内容不能为空', 'warning');
      return;
    }
    if (!chosenIdentity) {
      toast.show('请先选择一个身份', 'warning');
      return;
    }
    setSending(true);
    try {
      await api.putPost(
        { threadId, identityCode: chosenIdentity, content, replyToPostId: replyTo?.model?.id },
        authOpts(token),
      );
      setReplyText('');
      setReplyTo(null);
      toast.show('回帖成功');
      postsQuery.refetch();
      threadQuery.refetch();
    } catch (err) {
      toast.show(`回帖失败：${errorMessage(err)}`);
    } finally {
      setSending(false);
    }
  };

  const jumpToFloor = (raw: string) => {
    const f = raw.trim();
    if (!/^\d+$/.test(f)) {
      toast.show('请输入楼层号', 'warning');
      return;
    }
    setJumpInput('');
    setHighlightFloor(f);
    scrolledForFloor.current = '';
    setTargetFloor(f);
  };

  const dialogContent = useMemo(() => {
    if (!dialog) return null;
    switch (dialog.kind) {
      case 'appreciateThread':
        return { title: '确定花费 1 个小鱼干感谢楼主？', message: undefined, confirmLabel: '确定', danger: false };
      case 'appreciatePost':
        return { title: '确定花费 1 个小鱼干感谢层主？', message: undefined, confirmLabel: '确定', danger: false };
      case 'deleteThread':
        return { title: `删除主题 ${formatThreadId(threadId)}？`, message: '删除后无法恢复。', confirmLabel: '删除', danger: true };
      case 'deletePost':
        return { title: `删除第 ${dialog.post.floor} 楼？`, message: '删除后无法恢复。', confirmLabel: '删除', danger: true };
      case 'reportThread':
        return {
          title: `举报主题 ${formatThreadId(threadId)}？`,
          message: '确认提交举报，处理结果由管理员判定。',
          confirmLabel: '举报',
          danger: false,
        };
      case 'reportPost':
        return {
          title: `举报第 ${dialog.post.floor} 楼？`,
          message: '确认提交举报，处理结果由管理员判定。',
          confirmLabel: '举报',
          danger: false,
        };
    }
  }, [dialog, threadId]);

  const headerTitle = thread?.title || formatThreadId(threadId);

  if (threadQuery.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Stack.Screen options={{ title: headerTitle }} />
        <Loading label="加载主题中…" />
      </View>
    );
  }
  if (threadQuery.isError || !thread) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Stack.Screen options={{ title: headerTitle }} />
        <ErrorState message={errorMessage(threadQuery.error)} onRetry={() => threadQuery.refetch()} />
      </View>
    );
  }

  const display = threadDisplay(thread, prefs);
  const subscribed = subMention || subPost;
  const disableHate = thread.disableHate?.value === true;
  const showBody = display.kind !== 'collapsed' || revealed;

  const header = (
    <View>
      {display.kind === 'hidden' ? (
        <Card>
          <View style={styles.bannerRow}>
            <Text style={[styles.bannerText, { color: colors.textMuted }]}>{display.reason}</Text>
          </View>
        </Card>
      ) : null}
      {display.kind === 'collapsed' && !revealed ? (
        <Card>
          <View style={styles.bannerRow}>
            <Text style={[styles.bannerText, { color: colors.textSecondary }]}>{display.reason}</Text>
            <Pressable onPress={() => setRevealed(true)} hitSlop={8}>
              <Text style={[styles.reveal, { color: colors.primary }]}>仍要查看</Text>
            </Pressable>
          </View>
        </Card>
      ) : null}

      {showBody ? (
        <Card style={{ marginTop: display.kind === 'visible' ? 0 : 10 }}>
          <View style={styles.topicInner}>
            <Text style={[styles.topicMeta, { color: colors.textMuted }]}>
              {thread.category?.name ? `${thread.category.name} › ` : ''}
              {formatThreadId(threadId)}
            </Text>
            {thread.title ? <Text style={[styles.topicTitle, { color: colors.text }]}>{thread.title}</Text> : null}

            <View style={styles.authorRow}>
              <Avatar code={thread.identityCode || thread.identity?.code} isAlice={thread.isAlice?.value === true} size={36} />
              <Text style={[styles.authorName, { color: colors.text }]} numberOfLines={1}>
                {thread.identity?.code || thread.identityCode || '匿名'}
              </Text>
              <Text style={[styles.authorTime, { color: colors.textMuted }]}>
                {formatShortTime(tsToMs(thread.model?.createdAt))}
              </Text>
            </View>

            <View style={styles.topicContent}>
              <MarkdownView content={thread.content || ''} />
            </View>

            {(thread.tags ?? []).length > 0 ? (
              <View style={styles.tagsRow}>
                {(thread.tags ?? []).map((tag) => (
                  <Badge key={tag.model?.id ?? tag.name} bg={colors.primary} color="#ffffff">
                    #{tag.name}
                  </Badge>
                ))}
              </View>
            ) : null}

            <View style={styles.topicActions}>
              <View style={styles.actionsRow}>
                {guest ? (
                  <ActionIcon icon="link-outline" onPress={() => copyLink()} />
                ) : (
                <>
                <ActionIcon
                  icon="beer-outline"
                  activeIcon="beer"
                  value={thread.appreciationCount}
                  isActive={thread.isAppreciated}
                  disabled={thread.isAppreciated}
                  activeColor={colors.beer}
                  needConfirm
                  confirmText="确定花费 1 个小鱼干感谢楼主？"
                  onPress={doAppreciateThread}
                />
                <ActionIcon
                  icon="thumbs-up-outline"
                  activeIcon="thumbs-up"
                  value={Number(thread.likeCount || 0) - Number(thread.hateCount || 0)}
                  isActive={thread.isLike}
                  disabled={thread.isHate}
                  activeColor={colors.primary}
                  onPress={() => handleRateThread('like')}
                />
                {!disableHate ? (
                  <ActionIcon
                    icon="thumbs-down-outline"
                    activeIcon="thumbs-down"
                    isActive={thread.isHate}
                    disabled={thread.isLike}
                    activeColor={colors.textSecondary}
                    onPress={() => handleRateThread('hate')}
                  />
                ) : null}
                <ActionIcon
                  icon="star-outline"
                  activeIcon="star"
                  isActive={thread.isFav}
                  activeColor={colors.star}
                  onPress={handleFav}
                />
                <ActionIcon
                  icon={subscribed ? 'notifications' : 'notifications-outline'}
                  isActive={subscribed}
                  activeColor={colors.primary}
                  onPress={() => setSubscribeOpen(true)}
                />
                <ActionIcon icon="ellipsis-horizontal" onPress={() => setMenuOpen((v) => !v)} />
                </>
                )}
              </View>
            </View>

            {!guest && menuOpen ? (
              <View style={[styles.menu, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
                <Pressable
                  style={styles.menuItem}
                  onPress={() => {
                    setMenuOpen(false);
                    setSubscribeOpen(true);
                  }}
                >
                  <Ionicons name="notifications-outline" size={15} color={colors.textSecondary} />
                  <Text style={[styles.menuText, { color: colors.text }]}>订阅设置</Text>
                </Pressable>
                <Pressable
                  style={styles.menuItem}
                  onPress={() => {
                    setMenuOpen(false);
                    copyLink();
                  }}
                >
                  <Ionicons name="link-outline" size={15} color={colors.textSecondary} />
                  <Text style={[styles.menuText, { color: colors.text }]}>复制链接</Text>
                </Pressable>
                <Pressable
                  style={styles.menuItem}
                  onPress={() => {
                    setMenuOpen(false);
                    setDialog({ kind: 'reportThread' });
                  }}
                >
                  <Ionicons name="flag-outline" size={15} color={colors.textSecondary} />
                  <Text style={[styles.menuText, { color: colors.text }]}>举报</Text>
                </Pressable>
                {thread.canDelete ? (
                  <Pressable
                    style={styles.menuItem}
                    onPress={() => {
                      setMenuOpen(false);
                      setDialog({ kind: 'deleteThread' });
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
      ) : null}

      {display.kind !== 'hidden' ? (
        <>
          <View style={styles.toolbar}>
            <Pressable onPress={() => setOnlyAuthor((v) => !v)} style={styles.onlyAuthor} hitSlop={6}>
              <Ionicons
                name={onlyAuthor ? 'checkbox' : 'square-outline'}
                size={18}
                color={onlyAuthor ? colors.primary : colors.textMuted}
              />
              <Text style={[styles.onlyAuthorText, { color: colors.text }]}>只看楼主</Text>
            </Pressable>
            <View style={styles.sortRow}>
              {[
                { label: '最早', value: Sort.ASC },
                { label: '最新', value: Sort.DESC },
                { label: '热门', value: Sort.POPULAR },
              ].map((opt) => {
                const active = sort === opt.value;
                return (
                  <Pressable key={opt.value} onPress={() => setSort(opt.value)} hitSlop={6}>
                    <Text style={[styles.sortText, { color: active ? colors.primary : colors.textMuted, fontWeight: active ? '600' : '400' }]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.jumpRow}>
            <TextInput
              style={[styles.jumpInput, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder, color: colors.text }]}
              value={jumpInput}
              onChangeText={setJumpInput}
              placeholder="输入楼层号跳转"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              returnKeyType="go"
              onSubmitEditing={() => jumpToFloor(jumpInput)}
            />
            <Button title="跳转" size="sm" variant="soft" onPress={() => jumpToFloor(jumpInput)} />
            {postsQuery.hasPreviousPage ? (
              <Button
                title={postsQuery.isFetchingPreviousPage ? '加载中…' : '加载更早楼层'}
                size="sm"
                variant="ghost"
                loading={postsQuery.isFetchingPreviousPage}
                onPress={() => postsQuery.fetchPreviousPage()}
              />
            ) : null}
          </View>

          {highlightFloor ? (
            <View style={[styles.targetBar, { backgroundColor: colors.badgeBg }]}>
              <Text style={[styles.targetText, { color: colors.primary }]}>{resumedFloor === highlightFloor ? `上次读到第 ${highlightFloor} 楼` : `定位目标：第 ${highlightFloor} 楼`}</Text>
              {!postsQuery.isFetching && !postsQuery.isError && !posts.some((p) => p.floor === highlightFloor) ? (
                <Text style={[styles.targetText, { color: colors.textMuted }]}>当前读取范围内未找到目标楼层。</Text>
              ) : null}
              <Pressable
                onPress={() => {
                  setHighlightFloor('');
                  setTargetFloor('');
                }}
                hitSlop={8}
              >
                <Text style={[styles.targetReset, { color: colors.primary }]}>从第 1 楼查看</Text>
              </Pressable>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoider style={{ flex: 1, backgroundColor: colors.bg }} iosOffset={90}>
      <Stack.Screen options={{ title: headerTitle }} />
      <FlatList
        ref={listRef}
        data={display.kind === 'hidden' ? [] : posts}
        keyExtractor={(item, index) => item.model?.id ?? `p-${index}`}
        renderItem={({ item }) => (
          <PostItem
            post={item}
            thread={thread}
            prefs={prefs}
            highlighted={!!highlightFloor && item.floor === highlightFloor}
            readOnly={guest}
            onReply={(post) => setReplyTo(post)}
            onRate={handleRatePost}
            onAppreciate={(post) => setDialog({ kind: 'appreciatePost', post })}
            onReport={(post) => setDialog({ kind: 'reportPost', post })}
            onDelete={(post) => setDialog({ kind: 'deletePost', post })}
            onCopyLink={(post) => copyLink(post.floor)}
            onJumpToFloor={(floor) => jumpToFloor(floor)}
            onOpenRsa={(hint) =>
              router.push({
                pathname: '/rsa',
                params: {
                  ...(hint.cipher ? { cipher: hint.cipher } : {}),
                  ...(hint.publicKey ? { publicKey: hint.publicKey } : {}),
                },
              })
            }
          />
        )}
        ListHeaderComponent={<View style={styles.listHeader}>{header}</View>}
        ListEmptyComponent={
          display.kind === 'hidden' ? null : postsQuery.isPending ? (
            <Loading label="加载回复中…" />
          ) : postsQuery.isError ? (
            <ErrorState message={errorMessage(postsQuery.error)} onRetry={() => postsQuery.refetch()} />
          ) : (
            <EmptyState title="还没有人回帖" />
          )
        }
        ListFooterComponent={
          postsQuery.isFetchingNextPage ? (
            <Loading />
          ) : !postsQuery.hasNextPage && posts.length > 0 ? (
            <View style={styles.footerNote}>
              <Text style={[styles.footerNoteText, { color: colors.textMuted }]}>暂无更多</Text>
            </View>
          ) : null
        }
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24 }}
        onEndReached={() => {
          if (postsQuery.hasNextPage && !postsQuery.isFetchingNextPage) postsQuery.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        onViewableItemsChanged={({ viewableItems }) => {
          for (const v of viewableItems) recordReadFloor((v.item as Post)?.floor);
        }}
        viewabilityConfig={{ itemVisiblePercentThreshold: 30 }}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index + 220, animated: false });
          setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.2, animated: true }), 250);
        }}
      />

      {thread.isReadOnly ? (
        <View
          style={[
            styles.readOnly,
            { paddingBottom: insets.bottom + 12, borderTopColor: colors.separator, backgroundColor: colors.card },
          ]}
        >
          <Text style={[styles.readOnlyText, { color: colors.textMuted }]}>本主题帖已关闭回复。</Text>
        </View>
      ) : guest ? null : (
        <View style={{ paddingBottom: insets.bottom, backgroundColor: colors.card }}>
          <ReplyBar
            identities={identities}
            identityCode={chosenIdentity}
            onIdentityChange={setIdentityCode}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            value={replyText}
            onChangeText={setReplyText}
            sending={sending}
            onSend={sendReply}
          />
        </View>
      )}

      <ConfirmDialog
        visible={!guest && !!dialog}
        title={dialogContent?.title ?? ''}
        message={dialogContent?.message}
        confirmLabel={dialogContent?.confirmLabel}
        danger={dialogContent?.danger}
        loading={dialogBusy}
        onConfirm={confirmDialog}
        onCancel={() => (dialogBusy ? undefined : setDialog(null))}
      />

      <SubscribeDialog
        visible={!guest && subscribeOpen}
        mention={subMention}
        post={subPost}
        onChangeMention={setSubMention}
        onChangePost={setSubPost}
        onSave={saveSubscribe}
        onCancel={() => setSubscribeOpen(false)}
      />
    </KeyboardAvoider>
  );
}

const styles = StyleSheet.create({
  listHeader: { paddingTop: 12 },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  bannerText: { flex: 1, fontSize: 13 },
  reveal: { fontSize: 13, fontWeight: '600' },
  topicInner: { padding: 16 },
  topicMeta: { fontSize: 12, marginBottom: 6 },
  topicTitle: { fontSize: 20, fontWeight: '700', lineHeight: 27, marginBottom: 12 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  authorName: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  authorTime: { fontSize: 12 },
  topicContent: { marginTop: 14 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  topicActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, borderWidth: 1, borderRadius: 8, padding: 6, marginTop: 12 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6 },
  menuText: { fontSize: 13, fontWeight: '600' },
  toolbar: { flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 2 },
  onlyAuthor: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onlyAuthorText: { fontSize: 13 },
  sortRow: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12 },
  sortText: { fontSize: 13 },
  jumpRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  jumpInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
  targetBar: {
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  targetText: { fontSize: 12 },
  targetReset: { fontSize: 12, fontWeight: '600', marginLeft: 'auto' },
  footerNote: { paddingVertical: 16, alignItems: 'center' },
  footerNoteText: { fontSize: 12 },
  readOnly: { borderTopWidth: 1, paddingVertical: 14, alignItems: 'center' },
  readOnlyText: { fontSize: 13 },
});
