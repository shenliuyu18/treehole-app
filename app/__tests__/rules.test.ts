import test from 'node:test';
import assert from 'node:assert/strict';
import { prefsFromSetting, parseWords, parseIdList, serializeWords, serializeIdList, isValidWordsRaw } from '../src/rules/prefs';
import { threadDisplay, postDisplay, isExcludedFromTimeline, planRateChange, rateStateOf, rateValue, netDislikes } from '../src/rules/fold';
import { PostStatus, ThreadStatus, type Post, type Setting, type Thread } from '../src/grpc/types';

const prefs = prefsFromSetting({
  filteredWords: '["广告","spam"]',
  hideBadThreads: { value: true },
  hideBadPosts: { value: true },
  inactiveRead: { value: true },
  filteredCategoryIds: '[3]',
  filteredTagIds: '[7,9]',
} as Setting);

test('parseWords/serializeWords and invalid JSON fallback', () => {
  assert.deepEqual(parseWords('["a","b"]'), ['a', 'b']);
  assert.deepEqual(parseWords('not-json'), []);
  assert.deepEqual(parseWords('[1,2]'), []);
  assert.equal(isValidWordsRaw('not-json'), false);
  assert.equal(isValidWordsRaw('["a"]'), true);
  assert.equal(serializeWords([' a ', 'b', 'a', '']), '["a","b"]');
});

test('parseIdList/serializeIdList follow [1,2] convention', () => {
  assert.deepEqual(parseIdList('[1, 2,3]'), ['1', '2', '3']);
  assert.deepEqual(parseIdList('[]'), []);
  assert.deepEqual(parseIdList('abc'), []);
  assert.equal(serializeIdList(['1', '2', '2']), '[1,2]');
});

test('blocked words collapse thread by title or content', () => {
  const byTitle: Thread = { title: '这里有广告', content: 'ok', status: 0 };
  assert.deepEqual(threadDisplay(byTitle, prefs), { kind: 'collapsed', reason: '含屏蔽词「广告」，已折叠。' });
  const byContent: Thread = { title: 'ok', content: 'spam here', status: 0 };
  assert.equal(threadDisplay(byContent, prefs).kind, 'collapsed');
});

test('net dislikes >= 10 collapses only when fold setting enabled', () => {
  const t: Thread = { status: 0, likeCount: '1', hateCount: '11', title: 'x', content: 'y' };
  assert.equal(netDislikes(t), 10n);
  assert.deepEqual(threadDisplay(t, prefs), { kind: 'collapsed', reason: '净点踩达到 10，已折叠。' });
  assert.equal(threadDisplay(t, { ...prefs, foldThreads: false }).kind, 'visible');
  const nine: Thread = { status: 0, likeCount: '2', hateCount: '11' };
  assert.equal(threadDisplay(nine, prefs).kind, 'visible');
});

test('status HIDE/COLLAPSED and PostStatus rules', () => {
  assert.deepEqual(threadDisplay({ status: ThreadStatus.HIDE, hideReason: '违规' }), {
    kind: 'hidden',
    reason: '此主题已被隐藏。违规',
  });
  assert.deepEqual(threadDisplay({ status: ThreadStatus.COLLAPSED }), {
    kind: 'collapsed',
    reason: '此主题已被折叠。',
  });
  assert.deepEqual(postDisplay({ status: PostStatus.KILLED }), { kind: 'hidden', reason: '此楼已被删除。' });
  assert.deepEqual(postDisplay({ status: PostStatus.COLLAPSED, hideReason: '折叠原因' }), {
    kind: 'collapsed',
    reason: '折叠原因',
  });
  const hatePost: Post = { status: PostStatus.NORMAL, content: 'x', likeCount: '0', hateCount: '10' };
  assert.equal(postDisplay(hatePost, prefs).kind, 'collapsed');
  assert.equal(postDisplay(hatePost, { ...prefs, foldPosts: false }).kind, 'visible');
});

test('custom timeline exclusion by category and tag', () => {
  assert.equal(isExcludedFromTimeline({ categoryId: '3' }, prefs), true);
  assert.equal(isExcludedFromTimeline({ categoryId: '1', tags: [{ model: { id: '9' } }] }, prefs), true);
  assert.equal(isExcludedFromTimeline({ categoryId: '1', tags: [{ model: { id: '2' } }] }, prefs), false);
});

test('rate toggle plans cancel/switch like the web client', () => {
  assert.equal(rateStateOf({ isLike: true, isHate: false }), 'like');
  assert.equal(rateStateOf({ isLike: false, isHate: true }), 'hate');
  assert.equal(rateStateOf({}), 'none');
  assert.deepEqual(planRateChange('none', 'like'), { cancelFirst: false, next: 'like' });
  assert.deepEqual(planRateChange('like', 'like'), { cancelFirst: false, next: 'none' });
  assert.deepEqual(planRateChange('like', 'hate'), { cancelFirst: true, next: 'hate' });
  assert.deepEqual(planRateChange('hate', 'like'), { cancelFirst: true, next: 'like' });
  assert.equal(rateValue('like'), 1);
  assert.equal(rateValue('hate'), -1);
  assert.equal(rateValue('none'), 0);
});
