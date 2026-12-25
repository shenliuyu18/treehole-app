import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReadPositions, resumeFloor, updateReadPosition } from '../src/utils/readPosition';
import { formatFish } from '../src/utils/format';

test('parseReadPositions tolerates junk and keeps valid entries', () => {
  assert.deepEqual(parseReadPositions(null), {});
  assert.deepEqual(parseReadPositions('not json'), {});
  assert.deepEqual(parseReadPositions('{"26743":"42","x":"1","5":"0","6":7}'), { '26743': '42' });
});

test('updateReadPosition only moves forward', () => {
  const a = updateReadPosition({}, '100', '10');
  assert.equal(a['100'], '10');
  assert.equal(updateReadPosition(a, '100', '5'), a);
  assert.equal(updateReadPosition(a, '100', '11')['100'], '11');
  assert.equal(updateReadPosition(a, 'bad', '3'), a);
});

test('resumeFloor skips floor 1 and missing entries', () => {
  assert.equal(resumeFloor({ '1': '1' }, '1'), '');
  assert.equal(resumeFloor({ '1': '88' }, '1'), '88');
  assert.equal(resumeFloor({}, '1'), '');
});

test('formatFish trims proto double noise', () => {
  assert.equal(formatFish(undefined), '0');
  assert.equal(formatFish(0), '0');
  assert.equal(formatFish(12), '12');
  assert.equal(formatFish(12.5), '12.5');
  assert.equal(formatFish(0.1 + 0.2), '0.3');
});
