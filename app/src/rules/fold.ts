import { PostStatus, ThreadStatus, type Post, type Thread } from '../grpc/types';
import type { DisplayPrefs } from './prefs';

export type DisplayKind = 'visible' | 'collapsed' | 'hidden';

export interface DisplayResult {
  kind: DisplayKind;
  reason?: string;
}

export const FOLD_NET_HATE_THRESHOLD = 10n;

export function netDislikes(entity: { likeCount?: string; hateCount?: string }): bigint {
  return BigInt(entity.hateCount || '0') - BigInt(entity.likeCount || '0');
}

function findBlockedWord(
  entity: { content?: string; title?: string },
  prefs: DisplayPrefs,
): string | undefined {
  const content = entity.content ?? '';
  const title = entity.title ?? '';
  return prefs.words.find((w) => w && (content.includes(w) || title.includes(w)));
}

function foldByPrefs(
  entity: { content?: string; title?: string; likeCount?: string; hateCount?: string },
  prefs: DisplayPrefs,
  foldEnabled: boolean,
): DisplayResult {
  const word = findBlockedWord(entity, prefs);
  if (word) return { kind: 'collapsed', reason: `含屏蔽词「${word}」，已折叠。` };
  if (foldEnabled && netDislikes(entity) >= FOLD_NET_HATE_THRESHOLD) {
    return { kind: 'collapsed', reason: '净点踩达到 10，已折叠。' };
  }
  return { kind: 'visible' };
}

export function threadDisplay(thread: Thread, prefs?: DisplayPrefs | null): DisplayResult {
  if (thread.status === ThreadStatus.HIDE) {
    return { kind: 'hidden', reason: `此主题已被隐藏。${thread.hideReason ?? ''}` };
  }
  if (thread.status === ThreadStatus.COLLAPSED) {
    return { kind: 'collapsed', reason: thread.hideReason || '此主题已被折叠。' };
  }
  if (!prefs) return { kind: 'visible' };
  return foldByPrefs(thread, prefs, prefs.foldThreads);
}

export function postDisplay(post: Post, prefs?: DisplayPrefs | null): DisplayResult {
  if (post.status === PostStatus.HIDE) {
    return { kind: 'hidden', reason: `此楼已被隐藏。${post.hideReason ?? ''}` };
  }
  if (post.status === PostStatus.COLLAPSED) {
    return { kind: 'collapsed', reason: post.hideReason || '此楼已被折叠。' };
  }
  if (post.status === PostStatus.KILLED) {
    return { kind: 'hidden', reason: '此楼已被删除。' };
  }
  if (!prefs) return { kind: 'visible' };
  return foldByPrefs(post, prefs, prefs.foldPosts);
}

export function isExcludedFromTimeline(thread: Thread, prefs: DisplayPrefs): boolean {
  if (thread.categoryId && prefs.excludeCategoryIds.includes(String(thread.categoryId))) return true;
  if (prefs.excludeTagIds.length > 0) {
    const excluded = new Set(prefs.excludeTagIds);
    if ((thread.tags ?? []).some((tag) => tag.model?.id && excluded.has(String(tag.model.id)))) return true;
  }
  return false;
}

export type RateState = 'none' | 'like' | 'hate';

export function rateStateOf(entity: { isLike?: boolean; isHate?: boolean }): RateState {
  if (entity.isLike && !entity.isHate) return 'like';
  if (entity.isHate && !entity.isLike) return 'hate';
  return 'none';
}

export function rateValue(state: RateState): number {
  if (state === 'like') return 1;
  if (state === 'hate') return -1;
  return 0;
}

export interface RatePlan {
  cancelFirst: boolean;
  next: RateState;
}

export function planRateChange(current: RateState, click: 'like' | 'hate'): RatePlan {
  if (current === click) return { cancelFirst: false, next: 'none' };
  if (current !== 'none') return { cancelFirst: true, next: click };
  return { cancelFirst: false, next: click };
}
