import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJAccountAuthUrl, parseCallbackCode, parseCallbackParams, loginSourceForPlatform, JACCOUNT_REDIRECT_URI } from '../src/auth/oauth';
import { normalizeEmailAccount, validateEmailCode } from '../src/auth/email';

test('buildJAccountAuthUrl includes required OAuth parameters', () => {
  const url = buildJAccountAuthUrl(
    { authorizeUrl: 'https://jaccount.sjtu.edu.cn/oauth2/authorize', clientId: 'cid', scopes: ['basic', 'openid'] },
    JACCOUNT_REDIRECT_URI,
    'st-1',
  );
  assert.ok(url.startsWith('https://jaccount.sjtu.edu.cn/oauth2/authorize?'));
  assert.ok(url.includes('response_type=code'));
  assert.ok(url.includes('client_id=cid'));
  assert.ok(url.includes(`redirect_uri=${encodeURIComponent('treehole-auth://auth/jaccount')}`));
  assert.ok(url.includes(`scope=${encodeURIComponent('basic openid')}`));
  assert.ok(url.includes('state=st-1'));
});

test('parseCallbackCode extracts code from deep link', () => {
  assert.equal(parseCallbackCode('treehole-auth://auth/jaccount?code=abc123&state=xyz'), 'abc123');
  assert.equal(parseCallbackCode('treehole-auth://auth/jaccount?state=xyz'), null);
  const parsed = parseCallbackParams('treehole-auth://auth/jaccount?code=a%20b&state=s1');
  assert.equal(parsed.code, 'a b');
  assert.equal(parsed.state, 's1');
});

test('loginSourceForPlatform maps platform to LoginSource', () => {
  assert.equal(loginSourceForPlatform('ios'), 0);
  assert.equal(loginSourceForPlatform('android'), 1);
  assert.equal(loginSourceForPlatform('web'), 2);
});

test('normalizeEmailAccount strips @sjtu.edu.cn and rejects invalid input', () => {
  assert.equal(normalizeEmailAccount('  Foo.Bar@sjtu.edu.cn '), 'Foo.Bar');
  assert.equal(normalizeEmailAccount('foo123'), 'foo123');
  assert.throws(() => normalizeEmailAccount(''));
  assert.throws(() => normalizeEmailAccount('a@b.com'));
  assert.throws(() => normalizeEmailAccount('a b'));
});

test('validateEmailCode requires 6 digits', () => {
  assert.equal(validateEmailCode(' 123456 '), '123456');
  assert.throws(() => validateEmailCode('12345'));
  assert.throws(() => validateEmailCode('abcdef'));
});
