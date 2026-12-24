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

import { highlightSegments, threadMatchesKeyword, LOCAL_SEARCH } from '../src/utils/search';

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
});
