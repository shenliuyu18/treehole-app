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
import { usePrefs, useTheme } from '../../src/store/prefs';
import { formatShortTime, formatThreadId, tsToMs } from '../../src/utils/format';
import { mergeSubscribeFlags, subscribeFlags } from '../../src/utils/notifications';
import {
  anchorFloor,
  EMPTY_READ_POSITIONS,
  floorsAfter,
  parseReadPositions,
  resumeFloor,
  serializeReadPositions,
  updateReadPosition,
  type ReadPositions,
} from '../../src/utils/readPosition';

const READ_POS_KEY = 'treehole.read-positions';
// A floor only counts as "being read" once it has stayed substantially
// visible for a moment; floors that flash past during a fling never register.
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 40, minimumViewTime: 500 };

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
  // Scroll anchor and highlight are separate: resuming a reading position
  // scrolls to the anchor without drawing a highlight box around it, while
  // an explicit jump (quote/notification/floor input) also highlights.
  const [scrollFloor, setScrollFloor] = useState(initialFloor);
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
  const scrollAnimatedRef = useRef(false);
  const userScrolledRef = useRef(false);
  const readPosRef = useRef<ReadPositions>(EMPTY_READ_POSITIONS);
  const positionsLoadedRef = useRef(false);
  const writeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [resumedFloor, setResumedFloor] = useState('');
  // Posts wait for the saved position so the first load already starts at
  // the resume window — no flash of floor 1 followed by a jump.
  const [positionReady, setPositionReady] = useState(!!initialFloor);
  const [pill, setPill] = useState<{ kind: 'resume' | 'target'; floor: string } | null>(null);
  // Measured height of the bottom bar (reply bar / read-only notice) so the
  // floating pill always sits fully above it instead of guessing an offset —
  // the identity row made the reply bar taller than the old fixed 76 and
  // covered the pill's lower half.
  const [bottomBarHeight, setBottomBarHeight] = useState<number | null>(null);

  // Resume reading position when opened without an explicit floor target.
  useEffect(() => {
    let cancelled = false;
    // Never let a slow storage read block the thread.
    const giveUp = setTimeout(() => { if (!cancelled) setPositionReady(true); }, 800);
    AsyncStorage.getItem(READ_POS_KEY)
      .then((raw) => {
        if (cancelled) return;
        readPosRef.current = parseReadPositions(raw);
        if (!initialFloor) {
          const floor = resumeFloor(readPosRef.current, threadId);
          if (floor) {
            setResumedFloor(floor);
            setTargetFloor(floor);
            setScrollFloor(floor);
            setPill({ kind: 'resume', floor });
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(giveUp);
        positionsLoadedRef.current = true;
        if (!cancelled) setPositionReady(true);
      });
    return () => { cancelled = true; clearTimeout(giveUp); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  const flushReadPosition = useCallback(() => {
    if (writeTimerRef.current) {
      clearTimeout(writeTimerRef.current);
      writeTimerRef.current = null;
    }
    AsyncStorage.setItem(READ_POS_KEY, serializeReadPositions(readPosRef.current)).catch(() => {});
  }, []);

  const recordReadFloor = useCallback((floor?: string) => {
    // Recording before the saved map loads would overwrite other threads.
    if (!floor || !positionsLoadedRef.current) return;
    const next = updateReadPosition(readPosRef.current, threadId, floor);
    if (next === readPosRef.current) return;
    readPosRef.current = next;
    // Debounce storage writes; scrolling advances the anchor floor by floor.
    if (!writeTimerRef.current) {
      writeTimerRef.current = setTimeout(flushReadPosition, 1500);
    }
  }, [threadId, flushReadPosition]);

  useEffect(() => () => {
    if (writeTimerRef.current) flushReadPosition();
  }, [flushReadPosition]);

  // The pill explains where the list landed; it dismisses itself, on close,
  // or as soon as the user starts scrolling on their own.
  useEffect(() => {
    if (!pill) return;
    const t = setTimeout(() => setPill(null), 5000);
    return () => clearTimeout(t);
  }, [pill]);

  const threadQuery = useQuery({
    queryKey: ['thread', mode, threadId],
    // Guests must not count toward view statistics (the proxy also rewrites
    // this server-side as a backstop).
    queryFn: async ({ signal }) =>
      api.getThread(threadId, { ...authOpts(token, signal), shouldStatistic: !guest }),
    enabled: (!!token || guest) && !!threadId,
  });
  const thread = threadQuery.data;

  const postsQuery = useThreadPosts(threadId, { sort, onlyAuthor, targetFloor, enabled: positionReady });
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
    if (!scrollFloor) return;
    const index = posts.findIndex((p) => p.floor === scrollFloor);
    if (index < 0) return;
    if (scrolledForFloor.current === scrollFloor) return;
    scrolledForFloor.current = scrollFloor;
    // Resume lands instantly (animated only for an explicit floor jump);
    // viewPosition leaves a sliver of the previous floor as context above.
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({ index, viewPosition: 0.12, animated: scrollAnimatedRef.current });
    }, 0);
    return () => clearTimeout(timer);
  }, [posts, scrollFloor]);

  useEffect(() => {
    if (!highlightFloor) return;
    const clear = setTimeout(() => setHighlightFloor(''), 6000);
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

  // Upstream reply notifications are subscription-gated, so replying opts
  // this thread into mention notifications (unless disabled in settings).
  // The current subscribePost flag is preserved: PutSubscribe omits false
  // flags and the server may read an omitted flag as off.
  const ensureMentionSubscription = async () => {
    if (!token || !usePrefs.getState().autoSubscribe) return;
    try {
      const current = subscribeQuery.data ?? (await api.getSubscribe(threadId, authOpts(token)));
      const flags = subscribeFlags(current);
      if (flags.subscribeMention) return;
      const res = await api.putSubscribe(
        { threadId, ...mergeSubscribeFlags(flags, { subscribeMention: true }) },
        authOpts(token),
      );
      qc.setQueryData(['subscribe', threadId], res);
    } catch {
      // best effort: a subscribe failure must not fail the reply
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
      void ensureMentionSubscription();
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
    scrollAnimatedRef.current = true;
    setScrollFloor(f);
    setHighlightFloor(f);
    scrolledForFloor.current = '';
    setTargetFloor(f);
    setPill({ kind: 'target', floor: f });
  };

  const backToStart = useCallback(() => {
    setPill(null);
    setResumedFloor('');
    setScrollFloor('');
    setHighlightFloor('');
    setTargetFloor('');
    scrolledForFloor.current = '';
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    // The refetched first page replaces the resume window; stay at the top.
    setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }), 350);
  }, []);

  // Switching order/filter starts from that view's natural beginning; the
  // resume window must not leak into 最新/热门/只看楼主.
  const changeSort = (value: number) => {
    if (value === sort) return;
    setSort(value);
    setPill(null);
    setResumedFloor('');
    setScrollFloor('');
    setHighlightFloor('');
    setTargetFloor('');
    scrolledForFloor.current = '';
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const toggleOnlyAuthor = () => {
    setOnlyAuthor((v) => !v);
    setPill(null);
    setResumedFloor('');
    setScrollFloor('');
    setHighlightFloor('');
    setTargetFloor('');
    scrolledForFloor.current = '';
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  // Latest-handler ref: FlatList does not support swapping
  // onViewableItemsChanged, so pass one stable wrapper.
  const viewableHandlerRef = useRef<(info: { viewableItems: { item: Post; index: number | null }[] }) => void>(() => {});
  viewableHandlerRef.current = ({ viewableItems }) => {
    if (!userScrolledRef.current) return;
    // Scrolling up into the top of the loaded window pulls earlier floors
    // in, so context above the resume anchor is one continuous scroll.
    const firstIndex = viewableItems[0]?.index;
    if (
      firstIndex !== null && firstIndex !== undefined && firstIndex <= 2 &&
      postsQuery.hasPreviousPage && !postsQuery.isFetchingPreviousPage
    ) {
      postsQuery.fetchPreviousPage();
    }
    // Only sequential reading advances the anchor: 最新/热门/只看楼主 are
    // browsing modes, and programmatic jumps never set userScrolledRef.
    if (sort !== Sort.ASC || onlyAuthor) return;
    recordReadFloor(anchorFloor(viewableItems.map((v) => v.item?.floor)));
  };
  const onViewableItemsChanged = useCallback(
    (info: { viewableItems: { item: Post; index: number | null }[] }) => viewableHandlerRef.current(info),
    [],
  );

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
            <Pressable onPress={toggleOnlyAuthor} style={styles.onlyAuthor} hitSlop={6}>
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
                  <Pressable key={opt.value} onPress={() => changeSort(opt.value)} hitSlop={6}>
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
        initialNumToRender={15}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        onEndReached={() => {
          if (postsQuery.hasNextPage && !postsQuery.isFetchingNextPage) postsQuery.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        onScrollBeginDrag={() => {
          userScrolledRef.current = true;
          setPill(null);
        }}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY_CONFIG}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index + 220, animated: false });
          setTimeout(
            () => listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.12, animated: scrollAnimatedRef.current }),
            250,
          );
        }}
      />

      {pill ? (
        <View
          style={[
            styles.pill,
            {
              bottom: guest ? insets.bottom + 16 : (bottomBarHeight ?? insets.bottom + 96) + 12,
              backgroundColor: colors.card,
              borderColor: colors.cardBorder,
            },
          ]}
        >
          <Ionicons name="bookmark-outline" size={14} color={colors.primary} />
          <Text style={[styles.pillText, { color: colors.text }]}>
            {pill.kind === 'resume'
              ? floorsAfter(pill.floor, thread.replyCount) > 0
                ? `上次读到第 ${pill.floor} 楼，后面还有约 ${floorsAfter(pill.floor, thread.replyCount)} 楼`
                : `上次读到第 ${pill.floor} 楼`
              : !postsQuery.isFetching && !postsQuery.isError && posts.length > 0 && !posts.some((p) => p.floor === pill.floor)
                ? `未找到第 ${pill.floor} 楼`
                : `定位到第 ${pill.floor} 楼`}
          </Text>
          {pill.kind === 'resume' ? (
            <Pressable onPress={backToStart} hitSlop={8}>
              <Text style={[styles.pillAction, { color: colors.primary }]}>从头看</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => setPill(null)} hitSlop={8}>
            <Ionicons name="close" size={15} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {thread.isReadOnly ? (
        <View
          onLayout={(e) => setBottomBarHeight(e.nativeEvent.layout.height)}
          style={[
            styles.readOnly,
            { paddingBottom: insets.bottom + 12, borderTopColor: colors.separator, backgroundColor: colors.card },
          ]}
        >
          <Text style={[styles.readOnlyText, { color: colors.textMuted }]}>本主题帖已关闭回复。</Text>
        </View>
      ) : guest ? null : (
        <View
          onLayout={(e) => setBottomBarHeight(e.nativeEvent.layout.height)}
          style={{ paddingBottom: insets.bottom, backgroundColor: colors.card }}
        >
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
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '92%',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  pillText: { fontSize: 12.5, flexShrink: 1 },
  pillAction: { fontSize: 12.5, fontWeight: '600' },
  footerNote: { paddingVertical: 16, alignItems: 'center' },
  footerNoteText: { fontSize: 12 },
  readOnly: { borderTopWidth: 1, paddingVertical: 14, alignItems: 'center' },
  readOnlyText: { fontSize: 13 },
});
