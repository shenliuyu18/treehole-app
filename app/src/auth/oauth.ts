export interface OAuthConfigLike {
  authorizeUrl?: string;
  clientId?: string;
  scopes?: string[];
}

export const JACCOUNT_REDIRECT_URI = 'treehole-auth://auth/jaccount';
export const DEFAULT_JACCOUNT_AUTHORIZE_URL = 'https://jaccount.sjtu.edu.cn/oauth2/authorize';

export function loginSourceForPlatform(platform: string): number {
  const p = (platform || '').toLowerCase();
  if (p === 'ios') return 0;
  if (p === 'android') return 1;
  return 2;
}

export function buildJAccountAuthUrl(cfg: OAuthConfigLike, redirectUri: string, state: string): string {
  const base = cfg.authorizeUrl || DEFAULT_JACCOUNT_AUTHORIZE_URL;
  const scopes = cfg.scopes && cfg.scopes.length > 0 ? cfg.scopes.join(' ') : 'basic';
  const params: [string, string][] = [
    ['response_type', 'code'],
    ['client_id', cfg.clientId ?? ''],
    ['redirect_uri', redirectUri],
    ['scope', scopes],
    ['state', state],
  ];
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `${base}${base.includes('?') ? '&' : '?'}${query}`;
}

export function parseCallbackParams(url: string): { code: string | null; state: string | null } {
  const queryIndex = url.indexOf('?');
  if (queryIndex < 0) return { code: null, state: null };
  const query = url.slice(queryIndex + 1).split('#')[0];
  const params = new Map<string, string>();
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    const key = eq < 0 ? pair : pair.slice(0, eq);
    const raw = eq < 0 ? '' : pair.slice(eq + 1);
    try {
      params.set(key, decodeURIComponent(raw.replace(/\+/g, ' ')));
    } catch {
      params.set(key, raw);
    }
  }
  const code = params.get('code')?.trim() || null;
  const state = params.get('state')?.trim() || null;
  return { code, state };
}

export function parseCallbackCode(url: string): string | null {
  return parseCallbackParams(url).code;
}

export function createOAuthState(): string {
  const bytes = new Uint8Array(16);
  const c = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
