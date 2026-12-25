import { desktopHttpFetch } from '../../../shims/http-fetch';
import { createClient, DEFAULT_API_BASE, type CallOptions, type TreeHoleClient } from '../grpc/client';
import { ApiError } from '../grpc/transport';

// Guest preview goes through a read-only proxy that holds the session token
// server-side; the app itself never carries a token in guest mode.
export const GUEST_API_BASE = process.env.EXPO_PUBLIC_GUEST_API_BASE || 'https://guest.shenliuyu18.ccwu.cc';

// Same read-only proxy bound to a second zone: on some carrier/WiFi networks
// one Cloudflare zone is unreachable (DNS/SNI filtering) while another
// works, so guest requests fail over across bases on network errors.
export const GUEST_API_BASES: string[] = process.env.EXPO_PUBLIC_GUEST_API_BASE
  ? [GUEST_API_BASE]
  : [GUEST_API_BASE, 'https://guest.wzrysly.ccwu.cc'];

let guestBaseIndex = 0;

export function resetGuestBaseIndex(): void {
  guestBaseIndex = 0;
}

// Per-line timeouts: the first line gets a short budget so a hung
// connection (the common failure mode reaching Cloudflare from mainland
// networks — no error, just silence) fails over quickly instead of eating
// the transport's whole 15s budget and starving the remaining lines.
export const GUEST_LINE_TIMEOUTS_MS = [4000, 8000];

export function guestFailoverFetch(
  bases: string[] = GUEST_API_BASES,
  timeoutsMs: number[] = GUEST_LINE_TIMEOUTS_MS,
): typeof fetch {
  return async (input, init) => {
    const url = String(input);
    const outerSignal = init?.signal ?? undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt < bases.length; attempt++) {
      if (outerSignal?.aborted) throw outerSignal.reason ?? new Error('Aborted');
      const index = (guestBaseIndex + attempt) % bases.length;
      const target = url.replace(/^https?:\/\/[^/]+/, bases[index]);
      const controller = new AbortController();
      let timedOut = false;
      const budget = timeoutsMs[Math.min(attempt, timeoutsMs.length - 1)] ?? 8000;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, budget);
      const onOuterAbort = () => controller.abort();
      outerSignal?.addEventListener('abort', onOuterAbort);
      try {
        const res = await desktopHttpFetch(target, { ...init, signal: controller.signal });
        guestBaseIndex = index;
        return res;
      } catch (err) {
        // Caller-initiated abort (unmount / transport deadline) is final.
        if (outerSignal?.aborted) throw err;
        // A per-line timeout is a network-level failure: try the next line.
        if (timedOut) {
          const timeoutError = new Error('请求超时');
          timeoutError.name = 'TimeoutError';
          lastError = timeoutError;
          continue;
        }
        // Only network-level failures (DNS/connect/TLS) fail over; HTTP and
        // gRPC errors are real answers from a reachable proxy.
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        lastError = err;
      } finally {
        clearTimeout(timer);
        outerSignal?.removeEventListener('abort', onOuterAbort);
      }
    }
    throw lastError;
  };
}

export function resolveApiBase(guest: boolean): string {
  return guest ? GUEST_API_BASE : process.env.EXPO_PUBLIC_API_BASE || DEFAULT_API_BASE;
}

const authedClient: TreeHoleClient = createClient();
const guestClient: TreeHoleClient = createClient(GUEST_API_BASE, guestFailoverFetch());

let guestMode = false;

export function setGuestMode(guest: boolean): void {
  guestMode = guest;
}

export function isGuestMode(): boolean {
  return guestMode;
}

// Existing call sites keep using the `api` singleton; it delegates to the
// client for the current mode so guest requests hit the proxy host and
// logged-in requests keep hitting the real backend unchanged.
export function activeApiClient(): TreeHoleClient {
  return guestMode ? guestClient : authedClient;
}

export const api: TreeHoleClient = new Proxy(authedClient, {
  get(_target, prop) {
    const client = activeApiClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export function authOpts(token: string | null | undefined, signal?: AbortSignal): CallOptions {
  if (guestMode) return { signal };
  return token ? { token, signal } : { signal };
}

export const GUEST_UNAVAILABLE_MESSAGE = '游客预览暂时不可用，请登录后使用';
export const GUEST_RATE_LIMIT_MESSAGE = '游客预览访问太频繁，请稍后再试或登录后使用';

// The guest proxy reports degradation as HTTP 503 { error: 'guest_unavailable' }
// (token expired / kill switch) and rate limiting as HTTP 429. Map both to
// guest-specific copy instead of surfacing raw HTTP errors.
export function guestErrorMessage(err: unknown, guest: boolean = guestMode): string | null {
  if (!guest || !(err instanceof ApiError)) return null;
  if (err.code === 503 || err.message.includes('guest_unavailable')) return GUEST_UNAVAILABLE_MESSAGE;
  if (err.code === 429) return GUEST_RATE_LIMIT_MESSAGE;
  return null;
}

export function errorMessage(err: unknown): string {
  const guestMessage = guestErrorMessage(err);
  if (guestMessage) return guestMessage;
  if (err instanceof Error && err.message) return err.message;
  return '操作失败';
}

// Server reports "already checked in today" as gRPC UNKNOWN / ALREADY_EXISTS / FAILED_PRECONDITION
// on an HTTP 200 response; the web client treats those codes as a successful check-in.
export function isAlreadyCheckedInError(err: unknown): boolean {
  return err instanceof ApiError && (err.code === 2 || err.code === 6 || err.code === 9);
}
