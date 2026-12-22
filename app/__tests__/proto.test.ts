import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeMessage, decodeMessage } from '../src/grpc/proto';
import type { Thread, RateRequest, Setting, ThreadsResponse } from '../src/grpc/types';

test('Thread round-trips nested and repeated fields with string longs', () => {
  const bytes = encodeMessage('Thread', {
    model: { id: '1234567890123456789' },
    title: 'hello',
    categoryId: '3',
    tags: [
      { model: { id: '5' }, name: 'tag-a' },
      { model: { id: '6' }, name: 'tag-b' },
    ],
    content: 'body',
    likeCount: '42',
    status: 1,
  });
  const out = decodeMessage<Thread>('Thread', bytes);
  assert.equal(out.model?.id, '1234567890123456789');
  assert.equal(out.title, 'hello');
  assert.equal(out.categoryId, '3');
  assert.deepEqual(out.tags?.map((t) => t.name), ['tag-a', 'tag-b']);
  assert.equal(out.likeCount, '42');
  assert.equal(out.status, 1);
});

test('RateRequest encodes negative hate value', () => {
  const bytes = encodeMessage('RateRequest', { id: '9', type: -1 });
  const out = decodeMessage<RateRequest>('RateRequest', bytes);
  assert.equal(out.id, '9');
  assert.equal(out.type, -1);
});

test('Setting optional BoolValue and strings survive round-trip', () => {
  const bytes = encodeMessage('Setting', {
    filteredWords: '["foo","bar"]',
    filteredCategoryIds: '[1,2]',
    hideBadThreads: { value: true },
  });
  const out = decodeMessage<Setting>('Setting', bytes);
  assert.equal(out.filteredWords, '["foo","bar"]');
  assert.equal(out.filteredCategoryIds, '[1,2]');
  assert.equal(out.hideBadThreads?.value, true);
  assert.equal(out.inactiveRead, undefined);
});

test('empty response decodes to empty object and arrays default to []', () => {
  const out = decodeMessage<ThreadsResponse>('ThreadsResponse', encodeMessage('ThreadsResponse', {}));
  assert.deepEqual(out.threads, []);
  const empty = decodeMessage('EmptyRequest', encodeMessage('EmptyRequest', {}));
  assert.deepEqual(empty, {});
});
