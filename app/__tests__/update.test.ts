import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCdnRelease,
  compareVersions,
  decideUpdate,
  fetchLatestRelease,
  formatReleaseDate,
  isCacheFresh,
  normalizeVersion,
  parseAppJsonVersion,
  parseChangelog,
  parseLatestRelease,
  parseUpdateCache,
  parseUpdateStatus,
  UPDATE_API_URL,
  UPDATE_CDN_APP_JSON_URL,
  UPDATE_CDN_NOTES_URL,
  UPDATE_CHECK_TTL_MS,
  type LatestRelease,
} from '../src/utils/update';

const STANDARD_BODY = `# 亦可赛艇第三方客户端

Android / iOS 版本（桌面端暂未发布）。

<!-- treehole:changelog v1 -->
## v1.0.8 更新

- 「我的」页二级标题修复
- 通知未读角标，**不再漏**回复通知
- 发帖/回帖自动订阅（设置可关）

## 功能

- 登录：交大邮箱验证码
`;

test('normalizeVersion strips v prefix and rejects junk', () => {
  assert.equal(normalizeVersion('v1.0.8'), '1.0.8');
  assert.equal(normalizeVersion('1.0.8'), '1.0.8');
  assert.equal(normalizeVersion('v1.0.8-beta.1'), '1.0.8-beta.1');
  assert.equal(normalizeVersion('release-1'), null);
  assert.equal(normalizeVersion(''), null);
  assert.equal(normalizeVersion(null), null);
});

test('compareVersions follows semver ordering', () => {
  assert.ok(compareVersions('1.0.8', '1.0.7') > 0);
  assert.ok(compareVersions('1.0.7', '1.0.8') < 0);
  assert.equal(compareVersions('1.0.8', 'v1.0.8'), 0);
  assert.ok(compareVersions('1.1.0', '1.0.99') > 0);
  assert.ok(compareVersions('2.0.0', '1.9.9') > 0);
  assert.ok(compareVersions('1.0.8', '1.0.8-beta.1') > 0);
  assert.ok(compareVersions('1.0.8-beta.2', '1.0.8-beta.10') < 0);
  assert.ok(compareVersions('junk', '1.0.0') < 0);
});

test('parseChangelog reads the standard section and stops at next heading', () => {
  assert.deepEqual(parseChangelog(STANDARD_BODY, '1.0.8'), [
    '「我的」页二级标题修复',
    '通知未读角标，不再漏回复通知',
    '发帖/回帖自动订阅（设置可关）',
  ]);
});

test('parseChangelog works from heading alone (pre-standard releases)', () => {
  const body = '## v1.0.7 更新\n\n- 游客搜索入口\n- 其他\n\n## 功能\n\n- 登录\n';
  assert.deepEqual(parseChangelog(body, '1.0.7'), ['游客搜索入口', '其他']);
});

test('parseChangelog prefers the matching version heading', () => {
  const body = '## v1.0.7 更新\n\n- 旧\n\n## v1.0.8 更新\n\n- 新\n';
  assert.deepEqual(parseChangelog(body, '1.0.8'), ['新']);
});

test('parseChangelog falls back to truncated plain text', () => {
  const items = parseChangelog('# 标题\n\n这是一段没有标准更新段的说明。'.repeat(30));
  assert.equal(items.length, 1);
  assert.ok(items[0].length <= 241);
  assert.ok(items[0].endsWith('…'));
  assert.deepEqual(parseChangelog(''), []);
  assert.deepEqual(parseChangelog(null), []);
});

test('parseLatestRelease validates the GitHub payload', () => {
  const release = parseLatestRelease({
    tag_name: 'v1.0.8',
    body: STANDARD_BODY,
    html_url: 'https://github.com/shenliuyu18/treehole-app/releases/tag/v1.0.8',
    published_at: '2026-12-25T04:13:46Z',
    draft: false,
    prerelease: false,
  });
  assert.equal(release?.version, '1.0.8');
  assert.equal(parseLatestRelease({ tag_name: 'v1.0.8', draft: true }), null);
  assert.equal(parseLatestRelease({ tag_name: 'v1.0.8', prerelease: true }), null);
  assert.equal(parseLatestRelease({ tag_name: 'nightly' }), null);
  assert.equal(parseLatestRelease(null), null);
});

const latest = (version: string): LatestRelease => ({
  version,
  body: '',
  htmlUrl: `https://example.com/${version}`,
  publishedAt: '',
});

test('decideUpdate prompts only for newer, non-ignored versions', () => {
  assert.equal(decideUpdate({ currentVersion: '1.0.7', latest: latest('1.0.8'), ignoredVersion: null })?.version, '1.0.8');
  assert.equal(decideUpdate({ currentVersion: '1.0.8', latest: latest('1.0.8'), ignoredVersion: null }), null);
  assert.equal(decideUpdate({ currentVersion: '1.0.9', latest: latest('1.0.8'), ignoredVersion: null }), null);
  // Ignored version stays silent, the next one prompts again.
  assert.equal(decideUpdate({ currentVersion: '1.0.7', latest: latest('1.0.8'), ignoredVersion: '1.0.8' }), null);
  assert.equal(decideUpdate({ currentVersion: '1.0.7', latest: latest('1.0.9'), ignoredVersion: '1.0.8' })?.version, '1.0.9');
  assert.equal(decideUpdate({ currentVersion: null, latest: latest('1.0.8'), ignoredVersion: null }), null);
  assert.equal(decideUpdate({ currentVersion: '1.0.7', latest: null, ignoredVersion: null }), null);
});

test('update cache round-trips and throttles re-querying', () => {
  const now = 1_800_000_000_000;
  const cache = parseUpdateCache(JSON.stringify({ checkedAt: now, release: latest('1.0.8') }));
  assert.equal(cache?.release?.version, '1.0.8');
  assert.equal(isCacheFresh(cache, now + UPDATE_CHECK_TTL_MS - 1), true);
  assert.equal(isCacheFresh(cache, now + UPDATE_CHECK_TTL_MS), false);
  assert.equal(isCacheFresh(null, now), false);
  assert.equal(parseUpdateCache('not json'), null);
  assert.equal(parseUpdateCache(JSON.stringify({ checkedAt: 'x' })), null);
  assert.deepEqual(parseUpdateCache(JSON.stringify({ checkedAt: now, release: null })), {
    checkedAt: now,
    release: null,
  });
});

test('formatReleaseDate renders local date and tolerates junk', () => {
  assert.match(formatReleaseDate('2026-12-25T04:13:46Z'), /^2026-12-2[56]$/);
  assert.equal(formatReleaseDate(''), '');
  assert.equal(formatReleaseDate('not-a-date'), '');
});

test('CDN fallback payloads build a release', () => {
  assert.equal(parseAppJsonVersion({ expo: { version: '1.0.8' } }), '1.0.8');
  assert.equal(parseAppJsonVersion({ expo: {} }), null);
  assert.equal(parseAppJsonVersion(null), null);
  const release = buildCdnRelease({ expo: { version: '1.0.8' } }, STANDARD_BODY);
  assert.equal(release?.version, '1.0.8');
  assert.match(release?.htmlUrl ?? '', /releases\/tag\/v1\.0\.8$/);
  assert.equal(buildCdnRelease({}, ''), null);
});

function fakeRes(ok: boolean, status: number, jsonBody: unknown, textBody = '') {
  return { ok, status, json: async () => jsonBody, text: async () => textBody };
}

test('fetchLatestRelease uses GitHub API when reachable', async () => {
  const fetchImpl = async (url: string) => {
    assert.equal(url, UPDATE_API_URL);
    return fakeRes(true, 200, { tag_name: 'v1.0.8', body: STANDARD_BODY, html_url: 'https://x', published_at: '' });
  };
  const result = await fetchLatestRelease(fetchImpl as never);
  assert.equal(result.source, 'github-api');
  assert.equal(result.release?.version, '1.0.8');
  assert.equal(result.error, null);
});

test('fetchLatestRelease falls back to CDN when the API times out', async () => {
  const fetchImpl = async (url: string) => {
    if (url === UPDATE_API_URL) {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    }
    if (url === UPDATE_CDN_APP_JSON_URL) return fakeRes(true, 200, { expo: { version: '1.0.8' } });
    if (url === UPDATE_CDN_NOTES_URL) return fakeRes(true, 200, null, STANDARD_BODY);
    throw new Error(`unexpected ${url}`);
  };
  const result = await fetchLatestRelease(fetchImpl as never);
  assert.equal(result.source, 'cdn');
  assert.equal(result.release?.version, '1.0.8');
  assert.deepEqual(parseChangelog(result.release?.body, '1.0.8'), [
    '「我的」页二级标题修复',
    '通知未读角标，不再漏回复通知',
    '发帖/回帖自动订阅（设置可关）',
  ]);
});

test('fetchLatestRelease reports both failures instead of staying silent', async () => {
  const fetchImpl = async () => {
    throw new Error('Network request failed');
  };
  const result = await fetchLatestRelease(fetchImpl as never);
  assert.equal(result.release, null);
  assert.match(result.error ?? '', /GitHub API/);
  assert.match(result.error ?? '', /CDN/);
});

test('update status round-trips and tolerates junk', () => {
  const status = { checkedAt: 123, ok: false, source: null, latestVersion: null, error: '请求超时' };
  assert.deepEqual(parseUpdateStatus(JSON.stringify(status)), status);
  assert.equal(parseUpdateStatus('not json'), null);
  assert.equal(parseUpdateStatus(null), null);
});
