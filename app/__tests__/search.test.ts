import test from 'node:test';
import assert from 'node:assert/strict';
import { isAlreadyCheckedInError } from '../src/api/client';
import { ApiError } from '../src/grpc/transport';
import { parseThreadJump } from '../src/utils/search';

test('parseThreadJump handles bare and # thread ids', () => {
  assert.deepEqual(parseThreadJump('16501'), { threadId: '16501' });
  assert.deepEqual(parseThreadJump('#016501'), { threadId: '16501' });
  assert.deepEqual(parseThreadJump('  #42  '), { threadId: '42' });
  assert.equal(parseThreadJump('1234567'), null);
  assert.equal(parseThreadJump('#abc'), null);
});

test('parseThreadJump handles shared thread links with floors', () => {
  assert.deepEqual(parseThreadJump('https://treehole.jovianix.com/thread/16501?floor=3'), {
    threadId: '16501',
    floor: 3,
  });
  assert.deepEqual(parseThreadJump('treehole.jovianix.com/thread/123'), { threadId: '123' });
  assert.deepEqual(parseThreadJump('/thread/456?floor=1'), { threadId: '456', floor: 1 });
  assert.deepEqual(parseThreadJump('https://treehole.jovianix.com/thread/16501?floor=x'), { threadId: '16501' });
  assert.equal(parseThreadJump('https://example.com/thread/123'), null);
  assert.equal(parseThreadJump('https://treehole.jovianix.com/thread/abc'), null);
});

test('parseThreadJump rejects ordinary keywords', () => {
  assert.equal(parseThreadJump('食堂'), null);
  assert.equal(parseThreadJump('treehole'), null);
  assert.equal(parseThreadJump(''), null);
});

test('already-checked-in gRPC codes are recognised', () => {
  for (const code of [2, 6, 9]) {
    assert.equal(isAlreadyCheckedInError(new ApiError('今天已经签过到了', code)), true);
  }
  assert.equal(isAlreadyCheckedInError(new ApiError('invalid token', 16)), false);
  assert.equal(isAlreadyCheckedInError(new Error('今天已经签过到了')), false);
});

import { highlightSegments, threadMatchesKeyword, scanPageCoverage, drainPending, LOCAL_SEARCH } from '../src/utils/search';
import { fieldTimeToMs } from '../src/utils/format';

test('threadMatchesKeyword matches title/preview/content case-insensitively', () => {
  assert.equal(threadMatchesKeyword({ title: '约饭吗' }, '约'), true);
  assert.equal(threadMatchesKeyword({ preview: 'Hello World' }, 'hello'), true);
  assert.equal(threadMatchesKeyword({ content: '正文内容' }, '正文'), true);
  assert.equal(threadMatchesKeyword({ title: '食堂' }, '约'), false);
  assert.equal(threadMatchesKeyword({ title: '食堂' }, '  '), false);
  assert.equal(threadMatchesKeyword({}, '约'), false);
});

test('highlightSegments flags keyword hits', () => {
  assert.deepEqual(highlightSegments('约饭约球', '约'), [
    { text: '约', hit: true },
    { text: '饭', hit: false },
    { text: '约', hit: true },
    { text: '球', hit: false },
  ]);
  assert.deepEqual(highlightSegments('Hello', 'hello'), [{ text: 'Hello', hit: true }]);
  assert.deepEqual(highlightSegments('食堂', '约'), [{ text: '食堂', hit: false }]);
  assert.deepEqual(highlightSegments('食堂', ''), [{ text: '食堂', hit: false }]);
});

test('local search budgets stay within guest rate limit', () => {
  assert.ok(LOCAL_SEARCH.guestMaxPages < 60);
  assert.ok(LOCAL_SEARCH.authMaxPages * LOCAL_SEARCH.pageSize <= 1000);
  // Backend caps GetLatestThreads at 10/page; requesting more makes the
  // first page look like a short final page and stops the scan at 10.
  assert.equal(LOCAL_SEARCH.pageSize, 10);
  assert.equal(LOCAL_SEARCH.authMaxPages * LOCAL_SEARCH.pageSize, 1000);
});

test('scanPageCoverage ignores pinned threads for coverage and cursor', () => {
  // Shape of a real first page: 2 pinned (2021 / 2026-02) + recent threads.
  const page = [
    { isTop: true, lastReplyAt: '1772104692806880413' },
    { isTop: true, lastReplyAt: '1638610645120360188' },
    { lastReplyAt: '1798159957948030957' },
    { lastReplyAt: '1798125277132366259' },
  ];
  const cov = scanPageCoverage(page, fieldTimeToMs);
  assert.equal(cov.countable, 2);
  assert.equal(cov.cursor, '1798125277132366259');
  assert.equal(new Date(cov.oldestMs!).getFullYear(), 2026);
  assert.ok(cov.oldestMs! > fieldTimeToMs('1638610645120360188'));
});

test('scanPageCoverage handles empty and all-pinned pages', () => {
  assert.deepEqual(scanPageCoverage([], fieldTimeToMs), { cursor: '0', oldestMs: null, countable: 0 });
  const cov = scanPageCoverage([{ isTop: true, lastReplyAt: '1638610645120360188' }], fieldTimeToMs);
  assert.equal(cov.countable, 0);
  assert.equal(cov.oldestMs, null);
  assert.equal(cov.cursor, '1638610645120360188');
});

test('local search reveals matches in batches of 20', () => {
  assert.equal(LOCAL_SEARCH.batchSize, 20);
  const pending = Array.from({ length: 27 }, (_, i) => i);
  // First batch: exactly 20 shown, 7 held back for the next batch.
  const first = drainPending(pending, 0, LOCAL_SEARCH.batchSize);
  assert.equal(first.revealed.length, 20);
  assert.deepEqual(first.rest, [20, 21, 22, 23, 24, 25, 26]);
  // Next batch reveals the held-back hits before scanning more.
  const second = drainPending(first.rest, 20, 40);
  assert.deepEqual(second.revealed, [20, 21, 22, 23, 24, 25, 26]);
  assert.deepEqual(second.rest, []);
  // Already at target / empty queue: nothing moves.
  assert.deepEqual(drainPending([1, 2], 20, 20), { revealed: [], rest: [1, 2] });
  assert.deepEqual(drainPending([], 0, 20), { revealed: [], rest: [] });
});
