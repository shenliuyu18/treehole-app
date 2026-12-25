// Automatic update check against GitHub Releases.
//
// Release-notes format standard (v1) is documented in
// docs/release-notes-standard.md. In short, the release body contains:
//
//   <!-- treehole:changelog v1 -->
//   ## v1.0.8 更新
//
//   - 第一条更新
//   - 第二条更新
//
// parseChangelog extracts those bullet items; if the standard section is
// missing it falls back to a truncated plain-text rendering of the body so
// the update dialog still shows something meaningful.

export const UPDATE_REPO = 'shenliuyu18/treehole-app';
export const UPDATE_API_URL = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
/**
 * Fallback source when api.github.com is unreachable (common on mainland
 * networks, where the direct API connection often times out): jsDelivr
 * serves repo files from its CDN. The version in main's app.json only
 * changes in the release commit, so it equals the latest release version;
 * RELEASE_NOTES.md carries the standard changelog section.
 */
export const UPDATE_CDN_APP_JSON_URL = `https://cdn.jsdelivr.net/gh/${UPDATE_REPO}@main/app/app.json`;
export const UPDATE_CDN_NOTES_URL = `https://cdn.jsdelivr.net/gh/${UPDATE_REPO}@main/.github/RELEASE_NOTES.md`;
export const UPDATE_CACHE_KEY = 'treehole-update-check';
export const UPDATE_IGNORED_KEY = 'treehole-update-ignored-version';
export const UPDATE_STATUS_KEY = 'treehole-update-status';
/** Re-query GitHub at most once per this window; the cached result is reused. */
export const UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;

export interface LatestRelease {
  /** Normalized version without the leading "v", e.g. "1.0.8". */
  version: string;
  /** Raw release body (markdown). */
  body: string;
  htmlUrl: string;
  /** ISO timestamp, may be empty. */
  publishedAt: string;
}

export interface UpdateCache {
  checkedAt: number;
  release: LatestRelease | null;
}

const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function normalizeVersion(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = VERSION_RE.exec(raw.trim());
  if (!m) return null;
  return m[4] ? `${m[1]}.${m[2]}.${m[3]}-${m[4]}` : `${m[1]}.${m[2]}.${m[3]}`;
}

/**
 * Semver comparison. Returns >0 when a is newer than b, <0 when older,
 * 0 when equal. Unparseable versions compare as older than parseable ones.
 */
export function compareVersions(a: string, b: string): number {
  const pa = VERSION_RE.exec(a.trim());
  const pb = VERSION_RE.exec(b.trim());
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;
  for (let i = 1; i <= 3; i++) {
    const diff = Number(pa[i]) - Number(pb[i]);
    if (diff !== 0) return diff;
  }
  // A release outranks its own prereleases: 1.0.8 > 1.0.8-beta.1
  const preA = pa[4];
  const preB = pb[4];
  if (!preA && !preB) return 0;
  if (!preA) return 1;
  if (!preB) return -1;
  const partsA = preA.split('.');
  const partsB = preB.split('.');
  for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
    const x = partsA[i];
    const y = partsB[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x) ? Number(x) : null;
    const ny = /^\d+$/.test(y) ? Number(y) : null;
    if (nx !== null && ny !== null) {
      if (nx !== ny) return nx - ny;
    } else if (nx !== null) {
      return -1; // numeric identifiers rank below alphanumeric ones
    } else if (ny !== null) {
      return 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/** Strip the small markdown subset allowed in changelog bullets. */
function cleanBullet(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function bulletsInSection(lines: string[], start: number): string[] {
  const items: string[] = [];
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (/^#{1,6}\s/.test(line)) break;
    const m = /^\s*[-*]\s+(.*\S)\s*$/.exec(line);
    if (m) {
      const item = cleanBullet(m[1]);
      if (item) items.push(item);
    }
  }
  return items;
}

/**
 * Extract changelog items from a release body following the v1 standard.
 * Lookup order: changelog marker comment, `## vX.Y.Z 更新` heading for the
 * given version, any `## …更新` heading, then a truncated body fallback.
 */
export function parseChangelog(body: string | null | undefined, version?: string): string[] {
  if (!body) return [];
  const lines = body.replace(/\r\n?/g, '\n').split('\n');

  const markerIdx = lines.findIndex((l) => /<!--\s*treehole:changelog\s+v1\s*-->/.test(l));
  if (markerIdx >= 0) {
    // Skip the heading line that follows the marker, then read its bullets.
    let i = markerIdx + 1;
    while (i < lines.length && lines[i].trim() === '') i++;
    if (i < lines.length && /^#{1,6}\s/.test(lines[i])) i++;
    const items = bulletsInSection(lines, i);
    if (items.length > 0) return items;
  }

  const normalized = version ? normalizeVersion(version) : null;
  const headingIdx = lines.findIndex((l) => {
    const m = /^##\s+v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*更新\s*$/.exec(l.trim());
    return !!m && (!normalized || normalizeVersion(m[1]) === normalized);
  });
  if (headingIdx >= 0) {
    const items = bulletsInSection(lines, headingIdx + 1);
    if (items.length > 0) return items;
  }

  const anyUpdateIdx = lines.findIndex((l) => /^##\s+.*更新\s*$/.test(l.trim()));
  if (anyUpdateIdx >= 0) {
    const items = bulletsInSection(lines, anyUpdateIdx + 1);
    if (items.length > 0) return items;
  }

  // Fallback: whole body as plain text, truncated.
  const text = body
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/^#{1,6}\s+.*$/gm, ' ')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return [];
  const cleaned = cleanBullet(text);
  return [cleaned.length > 240 ? `${cleaned.slice(0, 240)}…` : cleaned];
}

/** Parse a GitHub `releases/latest` API payload; null when unusable. */
export function parseLatestRelease(payload: unknown): LatestRelease | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  if (p.draft === true || p.prerelease === true) return null;
  const version = normalizeVersion(typeof p.tag_name === 'string' ? p.tag_name : null);
  if (!version) return null;
  return {
    version,
    body: typeof p.body === 'string' ? p.body : '',
    htmlUrl:
      typeof p.html_url === 'string' && p.html_url
        ? p.html_url
        : `https://github.com/${UPDATE_REPO}/releases/tag/v${version}`,
    publishedAt: typeof p.published_at === 'string' ? p.published_at : '',
  };
}

export function parseUpdateCache(raw: string | null | undefined): UpdateCache | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UpdateCache>;
    if (typeof parsed.checkedAt !== 'number') return null;
    const release = parsed.release;
    if (release !== null && release !== undefined) {
      if (
        typeof release !== 'object' ||
        typeof release.version !== 'string' ||
        !normalizeVersion(release.version)
      ) {
        return null;
      }
      return {
        checkedAt: parsed.checkedAt,
        release: {
          version: normalizeVersion(release.version) as string,
          body: typeof release.body === 'string' ? release.body : '',
          htmlUrl: typeof release.htmlUrl === 'string' ? release.htmlUrl : '',
          publishedAt: typeof release.publishedAt === 'string' ? release.publishedAt : '',
        },
      };
    }
    return { checkedAt: parsed.checkedAt, release: null };
  } catch {
    return null;
  }
}

export function isCacheFresh(cache: UpdateCache | null, now: number): boolean {
  return !!cache && now - cache.checkedAt < UPDATE_CHECK_TTL_MS && cache.checkedAt <= now;
}

/**
 * Decide whether to prompt. "暂不更新" is intentionally not persisted, so
 * the next app open re-evaluates the (possibly cached) result and prompts
 * again; only "忽略该版本" suppresses, and only up to that version.
 */
export function decideUpdate(args: {
  currentVersion: string | null;
  latest: LatestRelease | null;
  ignoredVersion: string | null;
}): LatestRelease | null {
  const { currentVersion, latest, ignoredVersion } = args;
  if (!currentVersion || !latest) return null;
  if (compareVersions(latest.version, currentVersion) <= 0) return null;
  if (ignoredVersion && compareVersions(latest.version, ignoredVersion) <= 0) return null;
  return latest;
}

/** Version from main's app.json payload (CDN fallback); null when unusable. */
export function parseAppJsonVersion(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const expo = (payload as Record<string, unknown>).expo;
  if (!expo || typeof expo !== 'object') return null;
  const version = (expo as Record<string, unknown>).version;
  return normalizeVersion(typeof version === 'string' ? version : null);
}

/** Build a LatestRelease from the CDN fallback payloads. */
export function buildCdnRelease(appJson: unknown, notesBody: string): LatestRelease | null {
  const version = parseAppJsonVersion(appJson);
  if (!version) return null;
  return {
    version,
    body: notesBody ?? '',
    htmlUrl: `https://github.com/${UPDATE_REPO}/releases/tag/v${version}`,
    publishedAt: '',
  };
}

export type UpdateSource = 'github-api' | 'cdn';

export interface UpdateFetchResult {
  release: LatestRelease | null;
  source: UpdateSource | null;
  /** Short failure reason when release is null, for the settings status line. */
  error: string | null;
}

type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}>;

async function fetchWithTimeout(fetchImpl: FetchLike, url: string, timeoutMs: number, headers?: Record<string, string>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function describeError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'AbortError') return '请求超时';
    return err.message || err.name;
  }
  return String(err);
}

/**
 * Fetch the latest release, trying the GitHub API first and the jsDelivr
 * CDN fallback second. Never throws; failure carries a short reason so the
 * settings page can show why no prompt appeared.
 */
export async function fetchLatestRelease(
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs = 10000,
): Promise<UpdateFetchResult> {
  let apiError: string;
  try {
    const res = await fetchWithTimeout(fetchImpl, UPDATE_API_URL, timeoutMs, {
      Accept: 'application/vnd.github+json',
    });
    if (res.ok) {
      const release = parseLatestRelease(await res.json());
      if (release) return { release, source: 'github-api', error: null };
      apiError = 'GitHub API 返回无法解析';
    } else {
      apiError = `GitHub API HTTP ${res.status}`;
    }
  } catch (err) {
    apiError = `GitHub API ${describeError(err)}`;
  }

  try {
    const [appRes, notesRes] = await Promise.all([
      fetchWithTimeout(fetchImpl, UPDATE_CDN_APP_JSON_URL, timeoutMs),
      fetchWithTimeout(fetchImpl, UPDATE_CDN_NOTES_URL, timeoutMs),
    ]);
    if (appRes.ok) {
      const release = buildCdnRelease(await appRes.json(), notesRes.ok ? await notesRes.text() : '');
      if (release) return { release, source: 'cdn', error: null };
    }
    return { release: null, source: null, error: `${apiError}；CDN 兜底 HTTP ${appRes.status}` };
  } catch (err) {
    return { release: null, source: null, error: `${apiError}；CDN 兜底 ${describeError(err)}` };
  }
}

export interface UpdateCheckStatus {
  checkedAt: number;
  ok: boolean;
  source: UpdateSource | null;
  latestVersion: string | null;
  error: string | null;
}

export function parseUpdateStatus(raw: string | null | undefined): UpdateCheckStatus | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<UpdateCheckStatus>;
    if (typeof p.checkedAt !== 'number' || typeof p.ok !== 'boolean') return null;
    return {
      checkedAt: p.checkedAt,
      ok: p.ok,
      source: p.source === 'github-api' || p.source === 'cdn' ? p.source : null,
      latestVersion: typeof p.latestVersion === 'string' ? p.latestVersion : null,
      error: typeof p.error === 'string' ? p.error : null,
    };
  } catch {
    return null;
  }
}

/** "2026-12-25T04:13:46Z" -> "2026-12-25" in local time; '' when invalid. */
export function formatReleaseDate(publishedAt: string): string {
  if (!publishedAt) return '';
  const d = new Date(publishedAt);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
