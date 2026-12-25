import { NotificationType, type Notification, type Subscribe } from '../grpc/types';

// The server may treat NotificationQueryRequest.type as a filter (proto3
// enum: omitting it is indistinguishable from THREAD_REPLIED), so the
// notification list queries each type separately and merges the streams.
// Each type keeps its own `last` cursor; a stream is done when a page comes
// back short/empty, stops advancing, or fails repeatedly.

export const NOTIFICATION_TYPES = [
  NotificationType.THREAD_REPLIED,
  NotificationType.POST_REPLIED,
  NotificationType.SYSTEM,
] as const;

export const NOTIFICATION_PAGE_SIZE = 10;

const MAX_STREAM_FAILURES = 2;

export interface NotificationStreamCursor {
  last: string;
  done: boolean;
  failures: number;
}

export type NotificationCursors = Record<number, NotificationStreamCursor>;

export function initialNotificationCursors(): NotificationCursors {
  const cursors: NotificationCursors = {};
  for (const type of NOTIFICATION_TYPES) {
    cursors[type] = { last: '0', done: false, failures: 0 };
  }
  return cursors;
}

export type NotificationStreamResult =
  | { type: number; items: Notification[] }
  | { type: number; error: true };

function updateAtValue(n: Notification): bigint {
  try {
    return BigInt(n.lastUpdateAt ?? '0');
  } catch {
    return 0n;
  }
}

export function compareNotificationsDesc(a: Notification, b: Notification): number {
  const av = updateAtValue(a);
  const bv = updateAtValue(b);
  if (av === bv) return 0;
  return av > bv ? -1 : 1;
}

function notificationKey(n: Notification): string {
  const id = n.model?.id;
  if (id) return `id:${id}`;
  return `fallback:${n.type ?? 0}:${n.sourceId?.value ?? ''}:${n.lastUpdateAt ?? ''}:${n.targetId?.value ?? ''}`;
}

// Merge one round of per-type pages into a single newest-first list,
// dropping duplicates (the same notification can surface in several streams
// if the server ignores the type filter).
export function mergeNotificationItems(groups: Notification[][]): Notification[] {
  const seen = new Set<string>();
  const out: Notification[] = [];
  for (const group of groups) {
    for (const n of group) {
      const key = notificationKey(n);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(n);
    }
  }
  out.sort(compareNotificationsDesc);
  return out;
}

export function advanceNotificationCursors(
  prev: NotificationCursors,
  results: NotificationStreamResult[],
  pageSize: number = NOTIFICATION_PAGE_SIZE,
): NotificationCursors {
  const next: NotificationCursors = { ...prev };
  for (const result of results) {
    const cursor = prev[result.type] ?? { last: '0', done: false, failures: 0 };
    if ('error' in result) {
      const failures = cursor.failures + 1;
      next[result.type] = { ...cursor, failures, done: failures >= MAX_STREAM_FAILURES };
      continue;
    }
    const items = result.items;
    if (items.length === 0) {
      next[result.type] = { ...cursor, done: true, failures: 0 };
      continue;
    }
    // Cursor for the next page is the oldest item of this page, matching the
    // previous single-stream behaviour (last item of a desc page).
    let oldest = items[0];
    for (const item of items) {
      if (updateAtValue(item) < updateAtValue(oldest)) oldest = item;
    }
    const last = oldest.lastUpdateAt ?? '0';
    const done = items.length < pageSize || last === '0' || last === cursor.last;
    next[result.type] = { last, done, failures: 0 };
  }
  return next;
}

export function hasMoreNotifications(cursors: NotificationCursors): boolean {
  return NOTIFICATION_TYPES.some((type) => !cursors[type]?.done);
}

export function formatUnreadBadge(count: number): string | undefined {
  if (!Number.isFinite(count) || count <= 0) return undefined;
  return count > 99 ? '99+' : String(Math.floor(count));
}

// Auto-subscribe on compose/reply defaults on: upstream only generates
// reply notifications for subscribed threads, so opting out is explicit.
export function parseAutoSubscribe(value: string | null | undefined): boolean {
  return value !== '0' && value !== 'false';
}

export interface SubscribeFlags {
  subscribeMention: boolean;
  subscribePost: boolean;
}

export function subscribeFlags(sub: Subscribe | undefined | null): SubscribeFlags {
  return {
    subscribeMention: sub?.subscribeMention?.value === true,
    subscribePost: sub?.subscribePost?.value === true,
  };
}

// Auto-subscribe must not clobber the flag it is not touching: PutSubscribe
// omits false flags, and the server may read an omitted flag as off.
export function mergeSubscribeFlags(
  current: SubscribeFlags,
  patch: Partial<SubscribeFlags>,
): SubscribeFlags {
  return {
    subscribeMention: patch.subscribeMention ?? current.subscribeMention,
    subscribePost: patch.subscribePost ?? current.subscribePost,
  };
}
