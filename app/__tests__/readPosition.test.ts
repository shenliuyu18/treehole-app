import test from 'node:test';
import assert from 'node:assert/strict';
import {
  anchorFloor,
  EMPTY_READ_POSITIONS,
  floorsAfter,
  parseReadPositions,
  resumeFloor,
  serializeReadPositions,
  updateReadPosition,
  type ReadPositions,
} from '../src/utils/readPosition';
import { formatFish } from '../src/utils/format';

test('parseReadPositions tolerates junk and keeps valid entries', () => {
  assert.deepEqual(parseReadPositions(null), EMPTY_READ_POSITIONS);
  assert.deepEqual(parseReadPositions('not json'), EMPTY_READ_POSITIONS);
  // Legacy flat format still parses.
  assert.deepEqual(parseReadPositions('{"26743":"42","x":"1","5":"0","6":7}'), {
    floors: { '26743': '42' },
    order: ['26743'],
  });
});

test('read positions round-trip through serialize/parse with order intact', () => {
  let pos = EMPTY_READ_POSITIONS;
  pos = updateReadPosition(pos, '300', '10');
  pos = updateReadPosition(pos, '100', '20');
  pos = updateReadPosition(pos, '300', '30');
  const back = parseReadPositions(serializeReadPositions(pos));
  assert.deepEqual(back, pos);
  assert.deepEqual(back.order, ['100', '300']);
});

test('updateReadPosition only moves forward', () => {
  const a = updateReadPosition(EMPTY_READ_POSITIONS, '100', '10');
  assert.equal(a.floors['100'], '10');
  assert.equal(updateReadPosition(a, '100', '5'), a);
  assert.equal(updateReadPosition(a, '100', '11').floors['100'], '11');
  assert.equal(updateReadPosition(a, 'bad', '3'), a);
});

test('resumeFloor skips floor 1 and missing entries', () => {
  assert.equal(resumeFloor({ floors: { '1': '1' }, order: ['1'] }, '1'), '');
  assert.equal(resumeFloor({ floors: { '1': '88' }, order: ['1'] }, '1'), '88');
  assert.equal(resumeFloor(EMPTY_READ_POSITIONS, '1'), '');
});

test('anchorFloor picks the topmost viewable floor, ignoring junk', () => {
  assert.equal(anchorFloor(['42', '43', '44']), '42');
  assert.equal(anchorFloor(['44', undefined, '42', '0', 'x']), '42');
  assert.equal(anchorFloor([]), '');
  assert.equal(anchorFloor([undefined]), '');
});

test('floorsAfter estimates remaining floors from reply count', () => {
  assert.equal(floorsAfter('42', '100'), 58);
  assert.equal(floorsAfter('100', '100'), 0);
  assert.equal(floorsAfter('120', '100'), 0);
  assert.equal(floorsAfter('42', undefined), 0);
  assert.equal(floorsAfter('', '100'), 0);
});

test('updateReadPosition refreshes recency so active threads survive eviction', () => {
  let pos: ReadPositions = EMPTY_READ_POSITIONS;
  for (let i = 1; i <= 200; i++) pos = updateReadPosition(pos, String(i), '5');
  pos = updateReadPosition(pos, '1', '9'); // thread 1 becomes most recent
  pos = updateReadPosition(pos, '201', '5'); // evicts least recent (thread 2)
  assert.equal(pos.floors['1'], '9');
  assert.equal(pos.floors['2'], undefined);
  assert.equal(Object.keys(pos.floors).length, 200);
});

test('formatFish trims proto double noise', () => {
  assert.equal(formatFish(undefined), '0');
  assert.equal(formatFish(0), '0');
  assert.equal(formatFish(12), '12');
  assert.equal(formatFish(12.5), '12.5');
  assert.equal(formatFish(0.1 + 0.2), '0.3');
});
