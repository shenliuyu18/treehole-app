import { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import {
  IdentityStatus,
  LoadDirection,
  ReportTarget,
  Sort,
  type Post,
  type Thread,
} from '../grpc/types';
import { avatarColor, fmtTime, formatThreadId, initialOf, tsToMs } from '../lib/format';
import { planRateChange, rateStateOf, rateValue, threadDisplay } from '../lib/fold';
import { useDisplayPrefs, useProfile } from '../lib/hooks';
import {
  IconBell,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconHate,
  IconLike,
  IconLink,
  IconSend,
  IconStar,
  IconX,
} from '../lib/icons';
import { Markdown } from '../components/Markdown';
import { PostItem } from '../components/PostItem';
import { contentRsaHint, type RsaHintParams } from '../lib/rsa';
import { useToast } from '../lib/toast';
import { ConfirmModal, type ConfirmSpec } from '../components/Confirm';
import RsaTool from './RsaTool';

const PAGE_SIZE = 15;
const SHARE_BASE = 'https://treehole.jovianix.com';

interface PostPageParam {
  top: string;
  last: string;
  direction: number;
}

interface PostPage {
  items: Post[];
  nextCursor: string;
}

function initialParam(targetFloor?: string): PostPageParam {
  const target = targetFloor && /^\d+$/.test(targetFloor) ? BigInt(targetFloor) : 0n;
  return {
    top: target > 7n ? String(target - 7n) : '0',
    last: '0',
    direction: LoadDirection.DOWN,
  };
}

function flattenPostPages(pages: PostPage[] | undefined, sort: number): Post[] {
  if (!pages) return [];
  const seen = new Set<string>();
  const out: Post[] = [];
  for (const page of pages) {
    for (const post of page.items) {
      const id = post.model?.id;
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      out.push(post);
    }
  }
  if (sort === Sort.POPULAR) return out;
  return out.sort((a, b) => {
    const diff = BigInt(a.floor || '0') - BigInt(b.floor || '0');
    const sign = diff > 0n ? 1 : diff < 0n ? -1 : 0;
    return sort === Sort.DESC ? -sign : sign;
  });
}

export default function ThreadDetail({
  token,
  threadId,
  initialFloor,
  onOpenTag,
  onDeleted,
}: {
  token: string;
  threadId: string;
  initialFloor?: string;
  onOpenTag?: (tagId: string, label: string) => void;
  onDeleted?: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const prefs = useDisplayPrefs(token);
  const profile = useProfile(token);
  const identities = (profile.data?.identities ?? []).filter((i) => (i.status ?? IdentityStatus.NORMAL) === 0);

  const [sort, setSort] = useState<number>(Sort.ASC);
  const [onlyAuthor, setOnlyAuthor] = useState(false);
  const [targetFloor, setTargetFloor] = useState(initialFloor ?? '');
  const [highlightFloor, setHighlightFloor] = useState(initialFloor ?? '');
  const [jumpInput, setJumpInput] = useState('');
  const [replyTo, setReplyTo] = useState<Post | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [identityCode, setIdentityCode] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [revealedThread, setRevealedThread] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [subDraft, setSubDraft] = useState({ mention: false, post: false });
  const [subSaving, setSubSaving] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null);
  const [rsaHint, setRsaHint] = useState<RsaHintParams | null>(null);

  const activeIdentity = identities.find((i) => i.isActive)?.code ?? identities[0]?.code ?? '';
  const chosenIdentity = identityCode || activeIdentity;

  const threadQuery = useQuery({
    queryKey: ['thread', threadId, token],
    queryFn: () => api.getThread(threadId, { ...authOpts(token), shouldStatistic: true }),
    enabled: !!token && !!threadId,
  });
  const thread = threadQuery.data;

  const postsQuery = useInfiniteQuery({
    queryKey: ['thread-posts', threadId, sort, onlyAuthor, targetFloor, token],
    initialPageParam: initialParam(targetFloor),
    queryFn: async ({ pageParam }) => {
      const res = await api.getThreadPostsEx(
        {
          threadId,
          top: pageParam.top,
          last: pageParam.last,
          size: PAGE_SIZE,
          sort,
          onlyAuthor,
          direction: pageParam.direction,
        },
        authOpts(token),
      );
      let items = res.posts ?? [];
      if (pageParam.direction === LoadDirection.UP) {
        const top = BigInt(pageParam.top || '0');
        items = items
          .filter((p) => BigInt(p.floor || '0') < top)
          .sort((a, b) => Number(BigInt(a.floor || '0') - BigInt(b.floor || '0')));
      }
      const nextCursor = items.length > 0 ? items[items.length - 1].floor ?? '0' : '0';
      return { items, nextCursor };
    },
    getPreviousPageParam: (firstPage, allPages) => {
      if (sort !== Sort.ASC || onlyAuthor) return undefined;
      const firstFloor = firstPage.items[0]?.floor;
      if (!firstFloor || BigInt(firstFloor) <= 1n) return undefined;
      const lastFloor = allPages[allPages.length - 1]?.items.at(-1)?.floor ?? firstFloor;
      return { top: firstFloor, last: lastFloor, direction: LoadDirection.UP };
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.items.length === 0) return undefined;
      if (sort === Sort.POPULAR) return undefined;
      if (lastPage.nextCursor === '0') return undefined;
      const prev = allPages[allPages.length - 2];
      if (prev && prev.nextCursor === lastPage.nextCursor) return undefined;
      const firstFloor = allPages[0]?.items[0]?.floor ?? '0';
      return { top: firstFloor, last: lastPage.nextCursor, direction: LoadDirection.DOWN };
    },
  });

  const posts = useMemo(() => flattenPostPages(postsQuery.data?.pages as PostPage[] | undefined, sort), [postsQuery.data, sort]);

  const subscribeQuery = useQuery({
    queryKey: ['subscribe', threadId, token],
    queryFn: () => api.getSubscribe(threadId, authOpts(token)),
    enabled: !!token && !!threadId,
  });
  const subscribed = subscribeQuery.data?.subscribeMention?.value === true || subscribeQuery.data?.subscribePost?.value === true;

  const markedRef = useRef('');
  useEffect(() => {
    if (!threadQuery.data) return;
    if (markedRef.current === threadId) return;
    markedRef.current = threadId;
    qc.invalidateQueries({ queryKey: ['threads'] });
  }, [threadQuery.data, threadId, qc]);

  useEffect(() => {
    if (!highlightFloor) return;
    const scrollTimer = window.setTimeout(() => {
      document.getElementById(`post-${highlightFloor}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    const clearTimer = window.setTimeout(() => setHighlightFloor(''), 3200);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightFloor, posts]);

  const updateThreadCache = (patch: Thread) => {
    qc.setQueryData(['thread', threadId, token], (old: Thread | undefined) => (old ? { ...old, ...patch } : patch));
    qc.invalidateQueries({ queryKey: ['threads'] });
  };

  const updatePostCache = (next: Post) => {
    const id = next.model?.id;
    if (!id) return;
    qc.setQueriesData({ queryKey: ['thread-posts', threadId] }, (old: unknown) => {
      const data = old as { pages?: PostPage[] } | undefined;
      if (!data?.pages) return old;
      return {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => (item.model?.id === id ? { ...item, ...next } : item)),
        })),
      };
    });
  };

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
          toast('原赞踩已取消，新状态提交未确认。请先读取当前状态。', 'warning');
          threadQuery.refetch();
          return;
        }
        throw err;
      }
    } catch (err) {
      toast(`操作失败：${errorMessage(err)}`, 'error');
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
          toast('原赞踩已取消，新状态提交未确认。请先读取当前状态。', 'warning');
          postsQuery.refetch();
          return;
        }
        throw err;
      }
    } catch (err) {
      toast(`操作失败：${errorMessage(err)}`, 'error');
    }
  };

  const handleFav = async () => {
    if (!thread) return;
    try {
      const res = await api.favThread({ id: threadId, isFav: !thread.isFav }, authOpts(token));
      updateThreadCache(res);
      toast(res.isFav ? '已收藏' : '已取消收藏', 'success');
    } catch (err) {
      toast(`操作失败：${errorMessage(err)}`, 'error');
    }
  };

  const copyLink = async (floor?: string) => {
    const url = `${SHARE_BASE}/thread/${threadId}${floor ? `?floor=${floor}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      toast('已复制链接', 'success');
    } catch {
      toast('复制失败', 'error');
    }
  };

  const openSubscribe = () => {
    setSubDraft({
      mention: subscribeQuery.data?.subscribeMention?.value === true,
      post: subscribeQuery.data?.subscribePost?.value === true,
    });
    setSubOpen(true);
  };

  const saveSubscribe = async () => {
    setSubSaving(true);
    try {
      const res = await api.putSubscribe(
        { threadId, subscribeMention: subDraft.mention, subscribePost: subDraft.post },
        authOpts(token),
      );
      qc.setQueryData(['subscribe', threadId, token], res);
      setSubOpen(false);
      toast(res.subscribeMention?.value || res.subscribePost?.value ? '已订阅' : '已取消订阅', 'success');
    } catch (err) {
      toast(`操作失败：${errorMessage(err)}`, 'error');
    } finally {
      setSubSaving(false);
    }
  };

  const askAppreciateThread = () => {
    setConfirm({
      title: '确定花费 1 个小鱼干感谢楼主？',
      confirmLabel: '确定',
      onConfirm: async () => {
        try {
          const res = await api.appreciateThread({ id: threadId, amount: 1 }, authOpts(token));
          updateThreadCache(res);
          qc.invalidateQueries({ queryKey: ['profile', token] });
          toast('感谢成功', 'success');
        } catch (err) {
          toast(`操作失败：${errorMessage(err)}`, 'error');
        }
      },
    });
  };

  const askAppreciatePost = (post: Post) => {
    const postId = post.model?.id ?? '';
    setConfirm({
      title: '确定花费 1 个小鱼干感谢层主？',
      confirmLabel: '确定',
      onConfirm: async () => {
        try {
          const res = await api.appreciatePost({ id: postId, amount: 1 }, authOpts(token));
          updatePostCache(res);
          qc.invalidateQueries({ queryKey: ['profile', token] });
          toast('感谢成功', 'success');
        } catch (err) {
          toast(`操作失败：${errorMessage(err)}`, 'error');
        }
      },
    });
  };

  const askDeleteThread = () => {
    setConfirm({
      title: `删除主题 ${formatThreadId(threadId)}？`,
      message: '删除后无法恢复。',
      confirmLabel: '删除',
      danger: true,
      onConfirm: async () => {
        try {
          await api.deleteThread(threadId, authOpts(token));
          qc.invalidateQueries({ queryKey: ['threads'] });
          toast('已删除', 'success');
          onDeleted?.();
        } catch (err) {
          toast(`操作失败：${errorMessage(err)}`, 'error');
        }
      },
    });
  };

  const askDeletePost = (post: Post) => {
    const postId = post.model?.id ?? '';
    setConfirm({
      title: `删除第 ${post.floor} 楼？`,
      message: '删除后无法恢复。',
      confirmLabel: '删除',
      danger: true,
      onConfirm: async () => {
        try {
          await api.deletePost(postId, authOpts(token));
          qc.invalidateQueries({ queryKey: ['thread-posts', threadId] });
          qc.invalidateQueries({ queryKey: ['thread', threadId, token] });
          toast('已删除', 'success');
        } catch (err) {
          toast(`操作失败：${errorMessage(err)}`, 'error');
        }
      },
    });
  };

  const askReportThread = () => {
    setConfirm({
      title: `举报主题 ${formatThreadId(threadId)}？`,
      message: '确认提交举报，处理结果由管理员判定。',
      confirmLabel: '举报',
      onConfirm: async () => {
        try {
          await api.putReport({ target: ReportTarget.THREAD, targetId: threadId }, authOpts(token));
          toast('主题举报已提交。', 'success');
        } catch (err) {
          toast(`操作失败：${errorMessage(err)}`, 'error');
        }
      },
    });
  };

  const askReportPost = (post: Post) => {
    const postId = post.model?.id ?? '';
    setConfirm({
      title: `举报第 ${post.floor} 楼？`,
      message: '确认提交举报，处理结果由管理员判定。',
      confirmLabel: '举报',
      onConfirm: async () => {
        try {
          await api.putReport({ target: ReportTarget.POST, targetId: postId }, authOpts(token));
          toast('举报已提交。', 'success');
        } catch (err) {
          toast(`操作失败：${errorMessage(err)}`, 'error');
        }
      },
    });
  };

  const sendReply = async () => {
    const content = replyText.trim();
    if (!content) { toast('内容不能为空', 'warning'); return; }
    if (!chosenIdentity) { toast('请先选择一个身份', 'warning'); return; }
    setSending(true);
    try {
      await api.putPost(
        { threadId, identityCode: chosenIdentity, content, replyToPostId: replyTo?.model?.id },
        authOpts(token),
      );
      setReplyText('');
      setReplyTo(null);
      toast('回帖成功', 'success');
      qc.invalidateQueries({ queryKey: ['thread-posts', threadId] });
      qc.invalidateQueries({ queryKey: ['thread', threadId, token] });
      qc.invalidateQueries({ queryKey: ['threads'] });
    } catch (err) {
      toast(`回帖失败：${errorMessage(err)}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const jumpToFloor = () => {
    const f = jumpInput.trim();
    if (!/^\d+$/.test(f)) { toast('请输入楼层号', 'warning'); return; }
    setJumpInput('');
    setHighlightFloor(f);
    setTargetFloor(f);
  };

  const resetFloorJump = () => {
    setHighlightFloor('');
    setTargetFloor('');
  };

  const changeSort = (next: number) => {
    setSort(next);
    resetFloorJump();
  };

  const toggleOnlyAuthor = () => {
    setOnlyAuthor((v) => !v);
    resetFloorJump();
  };

  if (threadQuery.isPending) return <div className="center">加载主题中…</div>;
  if (threadQuery.isError || !thread) {
    return (
      <div className="center">
        {errorMessage(threadQuery.error)}
        <button className="btn-mini" style={{ marginLeft: 8 }} onClick={() => threadQuery.refetch()}>重试</button>
      </div>
    );
  }

  const display = threadDisplay(thread, prefs);
  const disableHate = thread.disableHate?.value === true;
  const showBody = display.kind !== 'collapsed' || revealedThread;
  const threadRsa = contentRsaHint(thread.content);
  const net = Number(thread.likeCount || '0') - Number(thread.hateCount || '0');
  const ownerCode = thread.identityCode || thread.identity?.code;

  return (
    <>
      <div className="detail-scroll">
        {display.kind === 'hidden' ? (
          <div className="notice-card detail-notice">
            <div className="notice-row"><span className="notice-text">{display.reason}</span></div>
          </div>
        ) : null}

        {display.kind === 'collapsed' && !revealedThread ? (
          <div className="notice-card detail-notice">
            <div className="notice-row">
              <span className="notice-text">{display.reason}</span>
              <button className="reveal-btn" onClick={() => setRevealedThread(true)}>仍要查看</button>
            </div>
          </div>
        ) : null}

        {showBody ? (
          <div className="detail-head">
            <div className="meta-row">
              <span className="idbadge">{formatThreadId(threadId)}</span>
              <span className="time">{thread.category?.name ? `${thread.category.name} › ` : ''}{fmtTime(tsToMs(thread.model?.createdAt))}</span>
            </div>
            {thread.title ? <div className="detail-title">{thread.title}</div> : null}
            <div className="author">
              <div className="avatar" style={{ background: avatarColor(ownerCode) }}>{initialOf(ownerCode)}</div>
              <div>
                <div className="author-name">{ownerCode || '匿名'}</div>
                <div className="author-time">{fmtTime(tsToMs(thread.model?.createdAt))}</div>
              </div>
            </div>
            <div style={{ marginTop: 14 }}><Markdown content={thread.content || ''} /></div>
            {threadRsa ? (
              <button className="rsa-hint" onClick={() => setRsaHint(threadRsa)}>
                识别到{threadRsa.cipher ? '密文' : '公钥'}，打开 RSA 工具
              </button>
            ) : null}
            {(thread.tags ?? []).length > 0 ? (
              <div className="foot" style={{ marginTop: 12 }}>
                {(thread.tags ?? []).map((tag) => (
                  <button
                    key={tag.model?.id || tag.name}
                    className="tagbadge topic clickable"
                    onClick={() => { if (tag.model?.id && onOpenTag) onOpenTag(tag.model.id, tag.name || ''); }}
                  >
                    #{tag.name}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="detail-actions">
              <button className={'act-btn big' + (thread.isAppreciated ? ' active' : '')} disabled={!!thread.isAppreciated} onClick={askAppreciateThread}>
                🐟 {thread.appreciationCount ?? 0}
              </button>
              <button className={'act-btn big' + (thread.isLike ? ' active' : '')} disabled={!!thread.isHate} onClick={() => handleRateThread('like')}>
                <IconLike size={15} /> {net}
              </button>
              {!disableHate ? (
                <button className={'act-btn big' + (thread.isHate ? ' active danger' : '')} disabled={!!thread.isLike} onClick={() => handleRateThread('hate')}>
                  <IconHate size={15} />
                </button>
              ) : null}
              <button className={'act-btn big' + (thread.isFav ? ' active' : '')} onClick={handleFav}>
                <IconStar size={15} /> {thread.isFav ? '已收藏' : '收藏'}
              </button>
              <button className={'act-btn big' + (subscribed ? ' active' : '')} onClick={openSubscribe}>
                <IconBell size={15} /> {subscribed ? '已订阅' : '订阅'}
              </button>
              <span className="stat"><IconLink size={14} /> {thread.viewCount ?? 0}</span>
              <div className="menu-anchor">
                <button className="act-btn big" onClick={() => setMenuOpen((v) => !v)}>···</button>
                {menuOpen ? (
                  <div className="menu-pop right">
                    <button onClick={() => { setMenuOpen(false); openSubscribe(); }}>订阅设置</button>
                    <button onClick={() => { setMenuOpen(false); copyLink(); }}><IconCopy size={13} /> 复制链接</button>
                    <button onClick={() => { setMenuOpen(false); askReportThread(); }}>举报</button>
                    {thread.canDelete ? (
                      <button className="danger" onClick={() => { setMenuOpen(false); askDeleteThread(); }}>删除</button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {display.kind !== 'hidden' ? (
          <>
            <div className="thread-toolbar">
              <button className={'check-btn' + (onlyAuthor ? ' active' : '')} onClick={toggleOnlyAuthor}>
                {onlyAuthor ? '☑' : '☐'} 只看楼主
              </button>
              <div className="seg">
                {[
                  { label: '最早', value: Sort.ASC },
                  { label: '最新', value: Sort.DESC },
                  { label: '热门', value: Sort.POPULAR },
                ].map((opt) => (
                  <button key={opt.value} className={sort === opt.value ? 'active' : ''} onClick={() => changeSort(opt.value)}>
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="floor-jump">
                <input
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') jumpToFloor(); }}
                  placeholder="楼层号"
                  inputMode="numeric"
                />
                <button className="btn-mini" onClick={jumpToFloor}>跳转</button>
              </div>
              {targetFloor ? (
                <button className="link-btn" onClick={resetFloorJump}>从第 1 楼查看</button>
              ) : null}
            </div>

            <div className="posts">
              {postsQuery.data?.pages && postsQuery.hasPreviousPage ? (
                <div className="load-earlier">
                  <button className="btn-mini" disabled={postsQuery.isFetchingPreviousPage} onClick={() => postsQuery.fetchPreviousPage()}>
                    <IconChevronUp size={13} /> {postsQuery.isFetchingPreviousPage ? '加载中…' : '加载更早楼层'}
                  </button>
                </div>
              ) : null}
              {postsQuery.isPending && <div className="center">加载回复中…</div>}
              {postsQuery.isError && (
                <div className="center">
                  {errorMessage(postsQuery.error)}
                  <button className="btn-mini" style={{ marginLeft: 8 }} onClick={() => postsQuery.refetch()}>重试</button>
                </div>
              )}
              {!postsQuery.isPending && !postsQuery.isError && posts.length === 0 && <div className="center">还没有人回帖</div>}
              {posts.map((p) => (
                <PostItem
                  key={p.model?.id || `p-${p.floor}`}
                  post={p}
                  thread={thread}
                  prefs={prefs}
                  highlighted={!!highlightFloor && p.floor === highlightFloor}
                  onReply={setReplyTo}
                  onRate={handleRatePost}
                  onAppreciate={askAppreciatePost}
                  onReport={askReportPost}
                  onDelete={askDeletePost}
                  onCopyLink={(post) => copyLink(post.floor)}
                  onOpenRsa={setRsaHint}
                />
              ))}
              {postsQuery.isFetchingNextPage && <div className="center">加载更多…</div>}
              {!postsQuery.hasNextPage && !postsQuery.isFetchingNextPage && posts.length > 0 ? (
                <div className="center" style={{ padding: 16 }}>没有更多了</div>
              ) : null}
              {postsQuery.hasNextPage && !postsQuery.isFetchingNextPage && sort !== Sort.POPULAR ? (
                <div className="load-earlier">
                  <button className="btn-mini" onClick={() => postsQuery.fetchNextPage()}>
                    <IconChevronDown size={13} /> 加载更多楼层
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {display.kind !== 'hidden' ? (
        <div className="reply-wrap">
          {replyTo ? (
            <div className="reply-quote">
              <span>回复 #{replyTo.floor} @{replyTo.identity?.code || replyTo.identityCode || '匿名'}：{replyTo.preview || replyTo.content || ''}</span>
              <button onClick={() => setReplyTo(null)}><IconX size={13} /></button>
            </div>
          ) : null}
          <div className="replybar">
            {identities.length > 1 ? (
              <select className="identity-select" value={chosenIdentity} onChange={(e) => setIdentityCode(e.target.value)}>
                {identities.map((i) => <option key={i.model?.id} value={i.code}>{i.code}</option>)}
              </select>
            ) : null}
            <input
              className="reply-input"
              placeholder={chosenIdentity ? `以「${chosenIdentity}」身份回帖…` : '写回帖…'}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
            />
            <button className="btn-send" disabled={sending || !replyText.trim()} onClick={sendReply}>
              <IconSend size={16} />
            </button>
          </div>
        </div>
      ) : null}

      {subOpen ? (
        <div className="modal-mask" onClick={() => setSubOpen(false)}>
          <div className="modal confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><span>订阅设置</span><button className="modal-x" onClick={() => setSubOpen(false)}>×</button></div>
            <label className="toggle-row">
              <span>我的回帖被回复<br /><small className="profile-sub">有人在主题里回复我时通知我</small></span>
              <input type="checkbox" className="switch" checked={subDraft.mention} onChange={(e) => setSubDraft((d) => ({ ...d, mention: e.target.checked }))} />
            </label>
            <label className="toggle-row">
              <span>主题有新跟帖<br /><small className="profile-sub">该主题有新回复时通知我</small></span>
              <input type="checkbox" className="switch" checked={subDraft.post} onChange={(e) => setSubDraft((d) => ({ ...d, post: e.target.checked }))} />
            </label>
            <div className="confirm-actions">
              <button className="btn-ghost" onClick={() => setSubOpen(false)} disabled={subSaving}>取消</button>
              <button className="btn-primary btn-inline" onClick={saveSubscribe} disabled={subSaving}>{subSaving ? '保存中…' : '保存'}</button>
            </div>
          </div>
        </div>
      ) : null}

      {confirm && <ConfirmModal spec={confirm} onClose={() => setConfirm(null)} />}
      {rsaHint && <RsaTool initialCipher={rsaHint.cipher} initialPublicKey={rsaHint.publicKey} onClose={() => setRsaHint(null)} />}
    </>
  );
}
