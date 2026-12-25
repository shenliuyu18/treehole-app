import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkKey,
  chunkValue,
  manifestFor,
  parseManifest,
  planTokenHydration,
} from '../src/utils/sessionStorage';

test('chunkValue splits long values and round-trips', () => {
  const value = 'x'.repeat(4000);
  const chunks = chunkValue(value, 1500);
  assert.equal(chunks.length, 3);
  assert.equal(chunks.join(''), value);
  assert.deepEqual(chunkValue('abc', 1500), ['abc']);
  assert.deepEqual(chunkValue('', 1500), ['']);
});

test('manifest round-trips and rejects plain values', () => {
  assert.equal(parseManifest(manifestFor(3)), 3);
  assert.equal(parseManifest('some.jwt.token'), null);
  assert.equal(parseManifest(null), null);
  assert.equal(chunkKey('treehole_session', 2), 'treehole_session.2');
});

test('hydration prefers secure token and clears legacy plaintext', () => {
  assert.deepEqual(planTokenHydration('secure', 'legacy'), {
    token: 'secure',
    migrateLegacy: false,
    clearLegacy: true,
  });
  assert.deepEqual(planTokenHydration('secure', null), {
    token: 'secure',
    migrateLegacy: false,
    clearLegacy: false,
  });
});

test('hydration migrates legacy-only token once', () => {
  assert.deepEqual(planTokenHydration(null, 'legacy'), {
    token: 'legacy',
    migrateLegacy: true,
    clearLegacy: true,
  });
  assert.deepEqual(planTokenHydration(null, null), {
    token: null,
    migrateLegacy: false,
    clearLegacy: false,
  });
});
