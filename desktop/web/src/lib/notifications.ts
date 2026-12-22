import { decodeMessage } from '../grpc/proto';
import { NotificationType, type Notification, type Post, type SystemMessage, type Thread } from '../grpc/types';
import { base64ToBytes } from './bytes';

export type SourceInfo =
  | { kind: 'thread'; thread: Thread }
  | { kind: 'post'; post: Post }
  | { kind: 'system'; message: SystemMessage }
  | { kind: 'unknown'; reason: string };

export function parseNotificationSource(notification: Notification): SourceInfo {
  const typeUrl = notification.source?.typeUrl ?? '';
  const short = typeUrl.split('/').pop() ?? '';
  const value = notification.source?.value;
  if (!value) return { kind: 'unknown', reason: '通知没有来源内容。' };
  try {
    const bytes = base64ToBytes(value);
    const type = notification.type ?? NotificationType.THREAD_REPLIED;
    if (type === NotificationType.THREAD_REPLIED && short === 'model.Thread') {
      return { kind: 'thread', thread: decodeMessage<Thread>('Thread', bytes) };
    }
    if (type === NotificationType.POST_REPLIED && short === 'model.Post') {
      return { kind: 'post', post: decodeMessage<Post>('Post', bytes) };
    }
    if (type === NotificationType.SYSTEM && short === 'model.SystemMessage') {
      return { kind: 'system', message: decodeMessage<SystemMessage>('SystemMessage', bytes) };
    }
  } catch {
    return { kind: 'unknown', reason: '通知来源内容无法解析。' };
  }
  return { kind: 'unknown', reason: '暂不支持此通知来源类型。' };
}

export function notificationThreadTarget(notification: Notification): { threadId: string; floor?: string } | null {
  const source = parseNotificationSource(notification);
  if (source.kind === 'thread') {
    const threadId = source.thread.model?.id;
    const floor = notification.targetId?.value;
    if (!threadId) return null;
    return floor && floor !== '0' ? { threadId, floor } : { threadId };
  }
  if (source.kind === 'post') {
    const threadId = source.post.threadId;
    const floor = source.post.floor;
    if (!threadId) return null;
    return floor ? { threadId, floor } : { threadId };
  }
  if (source.kind === 'system') {
    const threadId = source.message.fromThreadId?.value;
    if (threadId && threadId !== '0') return { threadId };
  }
  return null;
}
