import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUEST_API_BASE,
  GUEST_RATE_LIMIT_MESSAGE,
  GUEST_UNAVAILABLE_MESSAGE,
  activeApiClient,
  authOpts,
  errorMessage,
  guestErrorMessage,
  isGuestMode,
  resolveApiBase,
  setGuestMode,
} from '../src/api/client';
import { createClient, DEFAULT_API_BASE } from '../src/grpc/client';
import { ApiError, GrpcWebTransport, encodeFrame } from '../src/grpc/transport';

function transportHost(client: unknown): string {
  return (client as { transport: { host: string } }).transport.host;
}

test('guest base is the read-only proxy, auth base is unchanged', () => {
  assert.equal(GUEST_API_BASE, 'https://guest.shenliuyu18.ccwu.cc');
  assert.equal(resolveApiBase(true), GUEST_API_BASE);
  assert.equal(resolveApiBase(false), process.env.EXPO_PUBLIC_API_BASE || DEFAULT_API_BASE);
});

test('setGuestMode switches the active client host and strips the token', () => {
  try {
    setGuestMode(false);
    assert.equal(isGuestMode(), false);
    assert.equal(transportHost(activeApiClient()), resolveApiBase(false));
    assert.deepEqual(authOpts('tok-1'), { token: 'tok-1', signal: undefined });

    setGuestMode(true);
    assert.equal(isGuestMode(), true);
    assert.equal(transportHost(activeApiClient()), GUEST_API_BASE);
    // Even if a stale token is passed, guest requests must not carry it.
    assert.deepEqual(authOpts('tok-1'), { signal: undefined });
    assert.equal(authOpts(null).token, undefined);
  } finally {
    setGuestMode(false);
  }
});

test('guest client sends no authorization header to the proxy host', async () => {
  const seen: { url: string; headers: Record<string, string> }[] = [];
  const trailer = new Uint8Array([0x80, 0, 0, 0, 15, ...new TextEncoder().encode('grpc-status:0\r\n')]);
  const body = new Uint8Array([...encodeFrame(new Uint8Array(0)), ...trailer]);
  const mockFetch: typeof fetch = async (url, init) => {
    seen.push({ url: String(url), headers: init?.headers as Record<string, string> });
    return new Response(body as unknown as BodyInit, {
      status: 200,
      headers: { 'content-type': 'application/grpc-web+proto' },
    });
  };
  setGuestMode(true);
  try {
    const client = createClient(GUEST_API_BASE, mockFetch);
    await client.getLatestThreads({ size: 20 }, authOpts('tok-should-not-leak'));
  } finally {
    setGuestMode(false);
  }
  assert.equal(seen[0].url, `${GUEST_API_BASE}/model.TreeHole/GetLatestThreads`);
  assert.equal(seen[0].headers.authorization, undefined);
});

test('guest degradation errors map to dedicated copy', () => {
  assert.equal(guestErrorMessage(new ApiError('guest_unavailable', 503), true), GUEST_UNAVAILABLE_MESSAGE);
  assert.equal(guestErrorMessage(new ApiError('HTTP 503', 503), true), GUEST_UNAVAILABLE_MESSAGE);
  assert.equal(guestErrorMessage(new ApiError('HTTP 429', 429), true), GUEST_RATE_LIMIT_MESSAGE);
  // Non-guest mode and unrelated errors keep their original message.
  assert.equal(guestErrorMessage(new ApiError('HTTP 503', 503), false), null);
  assert.equal(guestErrorMessage(new ApiError('permission denied', 7), true), null);
  assert.equal(guestErrorMessage(new Error('boom'), true), null);

  setGuestMode(true);
  try {
    assert.equal(errorMessage(new ApiError('guest_unavailable', 503)), GUEST_UNAVAILABLE_MESSAGE);
    assert.equal(errorMessage(new ApiError('HTTP 429', 429)), GUEST_RATE_LIMIT_MESSAGE);
  } finally {
    setGuestMode(false);
  }
  assert.equal(errorMessage(new ApiError('HTTP 503', 503)), 'HTTP 503');
});

test('transport surfaces the proxy JSON error code with the HTTP status', async () => {
  const mockFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ error: 'guest_unavailable' }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    });
  const transport = new GrpcWebTransport({ host: GUEST_API_BASE, fetchImpl: mockFetch });
  await assert.rejects(transport.unary('GetLatestThreads', new Uint8Array(0)), (err: unknown) => {
    assert.ok(err instanceof ApiError);
    assert.equal(err.code, 503);
    assert.equal(err.message, 'guest_unavailable');
    return true;
  });
});

test('guest failover fetch switches base on network error only', async () => {
  const { guestFailoverFetch, resetGuestBaseIndex } = await import('../src/api/client');
  resetGuestBaseIndex();
  const bases = ['https://a.example', 'https://b.example'];
  const seen: string[] = [];
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input: unknown) => {
      seen.push(String(input));
      if (String(input).startsWith('https://a.example')) throw new TypeError('Network request failed');
      return new Response('ok', { status: 200 });
    };
    const res = await guestFailoverFetch(bases)('https://a.example/model.TreeHole/Ping', { method: 'POST' });
    assert.equal(res.status, 200);
    assert.deepEqual(seen, ['https://a.example/model.TreeHole/Ping', 'https://b.example/model.TreeHole/Ping']);
    // HTTP error from a reachable proxy is an answer, not a failover trigger.
    seen.length = 0;
    globalThis.fetch = async (input: unknown) => {
      seen.push(String(input));
      return new Response('no', { status: 503 });
    };
    const res2 = await guestFailoverFetch(bases)('https://b.example/model.TreeHole/Ping', { method: 'POST' });
    assert.equal(res2.status, 503);
    assert.equal(seen.length, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('guest failover gives each line its own timeout budget', async () => {
  const { guestFailoverFetch, resetGuestBaseIndex } = await import('../src/api/client');
  resetGuestBaseIndex();
  const bases = ['https://a.example', 'https://b.example'];
  const seen: string[] = [];
  const realFetch = globalThis.fetch;
  try {
    // First line hangs until aborted (mainland -> Cloudflare silence);
    // second line must still get its own chance within its own budget.
    globalThis.fetch = (input: unknown, init?: { signal?: AbortSignal | null }) => {
      seen.push(String(input));
      if (String(input).startsWith('https://a.example')) {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      return Promise.resolve(new Response('ok', { status: 200 }));
    };
    const started = Date.now();
    const res = await guestFailoverFetch(bases, [30, 1000])('https://a.example/model.TreeHole/Ping', {
      method: 'POST',
    });
    assert.equal(res.status, 200);
    assert.deepEqual(seen, ['https://a.example/model.TreeHole/Ping', 'https://b.example/model.TreeHole/Ping']);
    assert.ok(Date.now() - started < 1000, 'failover must not wait for a shared budget');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('guest failover does not fail over on caller abort', async () => {
  const { guestFailoverFetch, resetGuestBaseIndex } = await import('../src/api/client');
  resetGuestBaseIndex();
  const bases = ['https://a.example', 'https://b.example'];
  const seen: string[] = [];
  const realFetch = globalThis.fetch;
  const caller = new AbortController();
  try {
    globalThis.fetch = (input: unknown, init?: { signal?: AbortSignal | null }) => {
      seen.push(String(input));
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    };
    const pending = guestFailoverFetch(bases, [5000, 5000])('https://a.example/model.TreeHole/Ping', {
      method: 'POST',
      signal: caller.signal,
    });
    setTimeout(() => caller.abort(), 20);
    await assert.rejects(pending, (err: unknown) => (err as { name?: string })?.name === 'AbortError');
    assert.equal(seen.length, 1, 'caller abort must not try the next line');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('guest failover surfaces timeout when every line hangs', async () => {
  const { guestFailoverFetch, resetGuestBaseIndex } = await import('../src/api/client');
  resetGuestBaseIndex();
  const bases = ['https://a.example', 'https://b.example'];
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = (_input: unknown, init?: { signal?: AbortSignal | null }) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    await assert.rejects(
      guestFailoverFetch(bases, [20, 20])('https://a.example/model.TreeHole/Ping', { method: 'POST' }),
      (err: unknown) => (err as { name?: string })?.name === 'TimeoutError',
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});
