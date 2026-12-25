import test from 'node:test';
import assert from 'node:assert/strict';
import type { Notification } from '../src/grpc/types';
import {
  advanceNotificationCursors,
  formatUnreadBadge,
  hasMoreNotifications,
  initialNotificationCursors,
  mergeNotificationItems,
  mergeSubscribeFlags,
  parseAutoSubscribe,
  subscribeFlags,
} from '../src/utils/notifications';

function n(id: string, type: number, lastUpdateAt: string): Notification {
  return { model: { id }, type, lastUpdateAt };
}

test('merge sorts newest first across types and dedupes by id', () => {
  const merged = mergeNotificationItems([
    [n('1', 0, '300'), n('2', 0, '100')],
    [n('3', 1, '200'), n('1', 0, '300')],
    [n('4', 2, '400')],
  ]);
  assert.deepEqual(
    merged.map((x) => x.model?.id),
    ['4', '1', '3', '2'],
  );
});

test('merge handles nanosecond-scale timestamps without precision loss', () => {
  const merged = mergeNotificationItems([
    [n('a', 0, '1766630400000000001')],
    [n('b', 1, '1766630400000000002')],
  ]);
  assert.deepEqual(
    merged.map((x) => x.model?.id),
    ['b', 'a'],
  );
});

test('full page advances cursor to oldest item, short page ends stream', () => {
  const prev = initialNotificationCursors();
  const full = Array.from({ length: 10 }, (_, i) => n(`f${i}`, 0, String(1000 - i * 10)));
  const next = advanceNotificationCursors(prev, [
    { type: 0, items: full },
    { type: 1, items: [n('x', 1, '500')] },
    { type: 2, items: [] },
  ]);
  assert.equal(next[0].last, '910');
  assert.equal(next[0].done, false);
  assert.equal(next[1].done, true);
  assert.equal(next[2].done, true);
  assert.equal(hasMoreNotifications(next), true);
});

test('cursor that stops advancing ends the stream instead of looping', () => {
  const prev = initialNotificationCursors();
  prev[0] = { last: '910', done: false, failures: 0 };
  const stuck = Array.from({ length: 10 }, (_, i) => n(`s${i}`, 0, '910'));
  const next = advanceNotificationCursors(prev, [{ type: 0, items: stuck }]);
  assert.equal(next[0].done, true);
});

test('stream errors keep cursor, retry, and give up after repeated failures', () => {
  let cursors = initialNotificationCursors();
  cursors = advanceNotificationCursors(cursors, [{ type: 1, error: true }]);
  assert.equal(cursors[1].done, false);
  assert.equal(cursors[1].last, '0');
  cursors = advanceNotificationCursors(cursors, [{ type: 1, error: true }]);
  assert.equal(cursors[1].done, true);
  // A success resets the failure count.
  cursors = advanceNotificationCursors(initialNotificationCursors(), [{ type: 1, error: true }]);
  cursors = advanceNotificationCursors(cursors, [{ type: 1, items: [n('y', 1, '10')] }]);
  assert.equal(cursors[1].failures, 0);
});

test('hasMoreNotifications is false once every stream is done', () => {
  const cursors = advanceNotificationCursors(initialNotificationCursors(), [
    { type: 0, items: [] },
    { type: 1, items: [] },
    { type: 2, items: [] },
  ]);
  assert.equal(hasMoreNotifications(cursors), false);
});

test('unread badge hides at zero and caps at 99+', () => {
  assert.equal(formatUnreadBadge(0), undefined);
  assert.equal(formatUnreadBadge(-3), undefined);
  assert.equal(formatUnreadBadge(1), '1');
  assert.equal(formatUnreadBadge(99), '99');
  assert.equal(formatUnreadBadge(100), '99+');
});

test('auto-subscribe merge preserves the untouched flag', () => {
  assert.deepEqual(mergeSubscribeFlags({ subscribeMention: false, subscribePost: true }, { subscribeMention: true }), {
    subscribeMention: true,
    subscribePost: true,
  });
  assert.deepEqual(mergeSubscribeFlags({ subscribeMention: true, subscribePost: false }, { subscribePost: true }), {
    subscribeMention: true,
    subscribePost: true,
  });
  assert.deepEqual(subscribeFlags(undefined), { subscribeMention: false, subscribePost: false });
  assert.deepEqual(subscribeFlags({ subscribeMention: { value: true } }), {
    subscribeMention: true,
    subscribePost: false,
  });
});

test('auto-subscribe preference defaults on, only explicit off disables', () => {
  assert.equal(parseAutoSubscribe(null), true);
  assert.equal(parseAutoSubscribe(undefined), true);
  assert.equal(parseAutoSubscribe('1'), true);
  assert.equal(parseAutoSubscribe('0'), false);
  assert.equal(parseAutoSubscribe('false'), false);
});
