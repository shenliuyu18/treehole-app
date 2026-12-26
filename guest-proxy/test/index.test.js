import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  handleRequest,
  stripShouldStatistic,
  MAX_BODY_BYTES,
} from '../src/index.js';

const BASE = 'https://guest.example.invalid';

// --- helpers -----------------------------------------------------------------

function frame(payload, flags = 0) {
  const out = new Uint8Array(5 + payload.length);
  out[0] = flags;
  out[1] = (payload.length >>> 24) & 0xff;
  out[2] = (payload.length >>> 16) & 0xff;
  out[3] = (payload.length >>> 8) & 0xff;
  out[4] = payload.length & 0xff;
  out.set(payload, 5);
  return out;
}

function varintField(fieldNumber, value) {
  // Only used with small field numbers/values in tests.
  return Uint8Array.from([(fieldNumber << 3) | 0, value]);
}

function concat(...parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

const emptyFrame = () => frame(new Uint8Array(0));

// PostsQueryRequest { threadId: 42 (field 1), onlyAuthor: true (field 6),
// shouldStatistic: <value> (field 7) }
function getThreadBody(shouldStatistic) {
  const fields = [varintField(1, 42), varintField(6, 1)];
  if (shouldStatistic !== undefined) fields.push(varintField(7, shouldStatistic));
  return frame(concat(...fields));
}

function grpcResponse(bodyBytes = emptyFrame(), { status = 200, headers = {} } = {}) {
  return new Response(bodyBytes, {
    status,
    headers: { 'content-type': 'application/grpc-web+proto', ...headers },
  });
}

function makeFetch(handler = () => grpcResponse()) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init, calls.length);
  };
  return { fetchImpl, calls };
}

function makeCache() {
  const store = new Map();
  return {
    store,
    async match(key) {
      const hit = store.get(key.url);
      return hit ? hit.clone() : undefined;
    },
    async put(key, response) {
      store.set(key.url, response.clone());
    },
  };
}

function makeCtx() {
  const pending = [];
  return {
    pending,
    waitUntil(p) {
      pending.push(p);
    },
    async flush() {
      await Promise.all(pending.splice(0));
    },
  };
}

function request(method, { httpMethod = 'POST', body = emptyFrame(), headers = {} } = {}) {
  return new Request(`${BASE}/model.TreeHole/${method}`, {
    method: httpMethod,
    headers: {
      'content-type': 'application/grpc-web+proto',
      'x-grpc-web': '1',
      'x-user-agent': 'grpc-web-javascript/0.1',
      accept: 'application/grpc-web+proto',
      'cf-connecting-ip': '203.0.113.7',
      ...headers,
    },
    body: httpMethod === 'POST' ? body : undefined,
  });
}

const envWithToken = { TREEHOLE_TOKEN: 'test-token-not-real' };

async function call(req, { env = envWithToken, fetchImpl, cache = null, ctx = makeCtx() } = {}) {
  const res = await handleRequest(req, env, ctx, { fetchImpl, cache });
  await ctx.flush();
  return res;
}

// --- allowlist / routing -------------------------------------------------------

test('write and personal-data methods are rejected 403 and never forwarded', async () => {
  const { fetchImpl, calls } = makeFetch();
  for (const method of [
    'PutThread',
    'PutPost',
    'DeleteThread',
    'RateThread',
    'FavThread',
    'CheckIn',
    'GetProfile',
    'GetUserThreads',
    'GetAllNotifications',
    'OAuthLogin',
    'GetOAuthConfig',
    'SearchThreads', // MVP: search not exposed
    'NoSuchMethod',
  ]) {
    const res = await call(request(method), { fetchImpl });
    assert.equal(res.status, 403, method);
    assert.deepEqual(await res.json(), { error: 'forbidden' });
  }
  assert.equal(calls.length, 0);
});

test('root and unknown paths are 404, non-POST is 405', async () => {
  const { fetchImpl, calls } = makeFetch();
  for (const path of ['/', '/model.TreeHole', '/model.TreeHole/Ping/extra', '/other']) {
    const res = await call(new Request(`${BASE}${path}`, { method: 'POST' }), { fetchImpl });
    assert.equal(res.status, 404, path);
  }
  const res = await call(request('Ping', { httpMethod: 'GET' }), { fetchImpl });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
  assert.equal(calls.length, 0);
});

test('wrong content-type is 415, grpc-web without +proto is accepted', async () => {
  const { fetchImpl, calls } = makeFetch();
  const bad = await call(
    request('Ping', { headers: { 'content-type': 'application/json' } }),
    { fetchImpl },
  );
  assert.equal(bad.status, 415);
  const ok = await call(
    request('Ping', { headers: { 'content-type': 'application/grpc-web' } }),
    { fetchImpl },
  );
  assert.equal(ok.status, 200);
  assert.equal(calls.length, 1);
});

test('body over 64KB is 413 and not forwarded', async () => {
  const { fetchImpl, calls } = makeFetch();
  const big = frame(new Uint8Array(MAX_BODY_BYTES)); // frame alone exceeds cap
  const res = await call(request('GetLatestThreads', { body: big }), { fetchImpl });
  assert.equal(res.status, 413);
  assert.deepEqual(await res.json(), { error: 'payload_too_large' });
  assert.equal(calls.length, 0);
});

// --- token handling ------------------------------------------------------------

test('missing or empty secret degrades to 503 without forwarding', async () => {
  const { fetchImpl, calls } = makeFetch();
  for (const env of [{}, { TREEHOLE_TOKEN: '' }, { TREEHOLE_TOKEN: '   ' }]) {
    const res = await call(request('GetLatestThreads'), { env, fetchImpl });
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'guest_unavailable' });
  }
  assert.equal(calls.length, 0);
});

test('injects secret token, strips client authorization and cookie', async () => {
  const { fetchImpl, calls } = makeFetch();
  const res = await call(
    request('GetLatestThreads', {
      headers: { authorization: 'client-supplied', cookie: 'session=abc' },
    }),
    { fetchImpl },
  );
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://proxy.treehole.qaq.ac.cn/model.TreeHole/GetLatestThreads');
  const sent = calls[0].init.headers;
  assert.equal(sent.get('authorization'), 'test-token-not-real');
  assert.equal(sent.get('cookie'), null);
  assert.equal(sent.get('content-type'), 'application/grpc-web+proto');
  assert.equal(sent.get('x-grpc-web'), '1');
  assert.equal(sent.get('x-user-agent'), 'grpc-web-javascript/0.1');
  assert.equal(sent.get('accept'), 'application/grpc-web+proto');
  // No CORS headers on the way back.
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});

test('upstream response headers are allowlisted (no token echo / cookie leak)', async () => {
  const { fetchImpl } = makeFetch(() =>
    grpcResponse(emptyFrame(), {
      headers: {
        'grpc-status': '0',
        'grpc-message': 'ok',
        // A compromised/buggy upstream echoing request headers must not be
        // able to hand the injected token (or any cookie) back to guests.
        authorization: 'test-token-not-real',
        'set-cookie': 'session=abc',
        'x-custom-upstream': 'nope',
        server: 'upstream',
      },
    }),
  );
  const res = await call(request('Ping'), { fetchImpl });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/grpc-web+proto');
  assert.equal(res.headers.get('grpc-status'), '0');
  assert.equal(res.headers.get('grpc-message'), 'ok');
  assert.equal(res.headers.get('authorization'), null);
  assert.equal(res.headers.get('set-cookie'), null);
  assert.equal(res.headers.get('x-custom-upstream'), null);
  assert.equal(res.headers.get('server'), null);
});

test('cached responses are header-allowlisted too (pre-fix cache entries)', async () => {
  const cache = makeCache();
  const { fetchImpl, calls } = makeFetch();
  const first = await call(request('GetAllCategories'), { fetchImpl, cache });
  assert.equal(first.status, 200);
  assert.equal(cache.store.size, 1);

  // Simulate an entry cached before the allowlist existed, carrying an
  // echoed authorization header; serving it must still strip the header.
  const [key] = [...cache.store.keys()];
  cache.store.set(
    key,
    new Response(emptyFrame(), {
      status: 200,
      headers: {
        'content-type': 'application/grpc-web+proto',
        'cache-control': 'public, max-age=3600',
        authorization: 'test-token-not-real',
        'set-cookie': 'session=abc',
      },
    }),
  );

  const second = await call(request('GetAllCategories'), { fetchImpl, cache });
  assert.equal(second.status, 200);
  assert.equal(calls.length, 1, 'served from cache');
  assert.equal(second.headers.get('authorization'), null);
  assert.equal(second.headers.get('set-cookie'), null);
  assert.equal(second.headers.get('cache-control'), null);
});

test('upstream UNAUTHENTICATED (header) degrades to 503', async () => {
  const { fetchImpl } = makeFetch(() =>
    grpcResponse(emptyFrame(), { headers: { 'grpc-status': '16', 'grpc-message': 'nope' } }),
  );
  const res = await call(request('GetLatestThreads'), { fetchImpl });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'guest_unavailable' });
});

test('upstream UNAUTHENTICATED (trailer frame) degrades to 503', async () => {
  const trailer = frame(new TextEncoder().encode('grpc-status: 16\r\ngrpc-message: expired\r\n'), 0x80);
  const { fetchImpl } = makeFetch(() => grpcResponse(concat(emptyFrame(), trailer)));
  const res = await call(request('GetLatestThreads'), { fetchImpl });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'guest_unavailable' });
});

test('other upstream gRPC errors pass through untouched', async () => {
  const trailer = frame(new TextEncoder().encode('grpc-status: 3\r\ngrpc-message: bad arg\r\n'), 0x80);
  const payload = concat(emptyFrame(), trailer);
  const { fetchImpl } = makeFetch(() => grpcResponse(payload));
  const res = await call(request('GetThread', { body: getThreadBody(0) }), { fetchImpl });
  assert.equal(res.status, 200);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), payload);
});

test('upstream fetch failure is 502', async () => {
  const fetchImpl = async () => {
    throw new Error('network down');
  };
  const res = await call(request('Ping'), { fetchImpl });
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { error: 'bad_gateway' });
});

// --- rate limiting -------------------------------------------------------------

test('rate limiter rejection is 429 with Retry-After and no forwarding', async () => {
  const { fetchImpl, calls } = makeFetch();
  const seenKeys = [];
  const env = {
    ...envWithToken,
    RATE_LIMITER: {
      async limit({ key }) {
        seenKeys.push(key);
        return { success: false };
      },
    },
  };
  const res = await call(request('GetLatestThreads'), { env, fetchImpl });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '60');
  assert.deepEqual(await res.json(), { error: 'rate_limited' });
  assert.deepEqual(seenKeys, ['203.0.113.7']);
  assert.equal(calls.length, 0);
});

test('absent rate limiter binding is skipped (local dev/tests)', async () => {
  const { fetchImpl, calls } = makeFetch();
  const res = await call(request('Ping'), { fetchImpl });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
});

// --- caching -------------------------------------------------------------------

test('cache: same method+body hits, different body misses', async () => {
  const cache = makeCache();
  let n = 0;
  const { fetchImpl, calls } = makeFetch(() =>
    grpcResponse(frame(Uint8Array.from([++n]))),
  );
  const bodyA = frame(varintField(2, 20));
  const bodyB = frame(varintField(2, 10));

  const first = await call(request('GetLatestThreads', { body: bodyA }), { fetchImpl, cache });
  assert.deepEqual(new Uint8Array(await first.arrayBuffer()), frame(Uint8Array.from([1])));

  const second = await call(request('GetLatestThreads', { body: bodyA }), { fetchImpl, cache });
  assert.deepEqual(new Uint8Array(await second.arrayBuffer()), frame(Uint8Array.from([1])));
  assert.equal(calls.length, 1, 'second identical request served from cache');
  assert.equal(second.headers.get('cache-control'), null, 'stored TTL header not leaked');

  const third = await call(request('GetLatestThreads', { body: bodyB }), { fetchImpl, cache });
  assert.deepEqual(new Uint8Array(await third.arrayBuffer()), frame(Uint8Array.from([2])));
  assert.equal(calls.length, 2, 'different body is a different cache key');
});

test('cache: Ping and GetThreadUserIdentities are not cached', async () => {
  const cache = makeCache();
  const { fetchImpl, calls } = makeFetch();
  await call(request('Ping'), { fetchImpl, cache });
  await call(request('Ping'), { fetchImpl, cache });
  await call(request('GetThreadUserIdentities'), { fetchImpl, cache });
  await call(request('GetThreadUserIdentities'), { fetchImpl, cache });
  assert.equal(calls.length, 4);
  assert.equal(cache.store.size, 0);
});

test('cache: non-200 and gRPC-error responses are not cached', async () => {
  const cache = makeCache();
  const failing = makeFetch(() => grpcResponse(emptyFrame(), { status: 500 }));
  await call(request('GetLatestThreads'), { fetchImpl: failing.fetchImpl, cache });
  await call(request('GetLatestThreads'), { fetchImpl: failing.fetchImpl, cache });
  assert.equal(failing.calls.length, 2);

  const grpcErr = makeFetch(() =>
    grpcResponse(emptyFrame(), { headers: { 'grpc-status': '14' } }),
  );
  await call(request('GetHottestThreads'), { fetchImpl: grpcErr.fetchImpl, cache });
  await call(request('GetHottestThreads'), { fetchImpl: grpcErr.fetchImpl, cache });
  assert.equal(grpcErr.calls.length, 2);
  assert.equal(cache.store.size, 0);
});

test('deleting the secret stops guest mode even with a warm cache', async () => {
  const cache = makeCache();
  const { fetchImpl, calls } = makeFetch();
  const ok = await call(request('GetAllCategories'), { fetchImpl, cache });
  assert.equal(ok.status, 200);
  assert.equal(cache.store.size, 1);

  const killed = await call(request('GetAllCategories'), { env: {}, fetchImpl, cache });
  assert.equal(killed.status, 503);
  assert.equal(calls.length, 1, 'no upstream call after kill switch');
});

// --- shouldStatistic rewrite ---------------------------------------------------

test('stripShouldStatistic removes field 7, keeps other fields byte-identical', () => {
  const input = getThreadBody(1);
  const out = stripShouldStatistic(input);
  assert.deepEqual(out, frame(concat(varintField(1, 42), varintField(6, 1))));

  // Already false / absent: unchanged apart from the removed field.
  assert.deepEqual(stripShouldStatistic(getThreadBody(0)), out);
  assert.deepEqual(stripShouldStatistic(getThreadBody(undefined)), out);

  // Length-delimited and fixed-width fields survive untouched.
  const withOtherTypes = frame(
    concat(
      varintField(1, 7),
      Uint8Array.from([(3 << 3) | 2, 3, 0xaa, 0xbb, 0xcc]), // field 3, bytes
      Uint8Array.from([(4 << 3) | 5, 1, 2, 3, 4]), // field 4, fixed32
      varintField(7, 1),
      Uint8Array.from([(6 << 3) | 1, 1, 2, 3, 4, 5, 6, 7, 8]), // field 6, fixed64
    ),
  );
  const stripped = stripShouldStatistic(withOtherTypes);
  assert.deepEqual(
    stripped,
    frame(
      concat(
        varintField(1, 7),
        Uint8Array.from([(3 << 3) | 2, 3, 0xaa, 0xbb, 0xcc]),
        Uint8Array.from([(4 << 3) | 5, 1, 2, 3, 4]),
        Uint8Array.from([(6 << 3) | 1, 1, 2, 3, 4, 5, 6, 7, 8]),
      ),
    ),
  );

  // Unparseable bodies are refused (null), never passed through.
  assert.equal(stripShouldStatistic(new Uint8Array(0)), null);
  assert.equal(stripShouldStatistic(Uint8Array.from([0, 0, 0])), null); // truncated header
  assert.equal(stripShouldStatistic(frame(Uint8Array.from([(1 << 3) | 0]))), null); // truncated varint value
  assert.equal(stripShouldStatistic(frame(Uint8Array.from([(1 << 3) | 3, 0]))), null); // group wire type
});

test('GetThread forwards with shouldStatistic stripped; true/false share cache', async () => {
  const cache = makeCache();
  const { fetchImpl, calls } = makeFetch();
  const res = await call(request('GetThread', { body: getThreadBody(1) }), {
    fetchImpl,
    cache,
  });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.deepEqual(
    new Uint8Array(calls[0].init.body),
    frame(concat(varintField(1, 42), varintField(6, 1))),
  );

  const res2 = await call(request('GetThread', { body: getThreadBody(0) }), {
    fetchImpl,
    cache,
  });
  assert.equal(res2.status, 200);
  assert.equal(calls.length, 1, 'rewritten bodies hash to the same cache key');
});

test('GetThread with unparseable body is 400 and not forwarded', async () => {
  const { fetchImpl, calls } = makeFetch();
  const res = await call(
    request('GetThread', { body: frame(Uint8Array.from([(7 << 3) | 0])) }),
    { fetchImpl },
  );
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'bad_request' });
  assert.equal(calls.length, 0);
});

test('GetThreadPostsEx body is forwarded byte-identical (its field 7 is direction)', async () => {
  const { fetchImpl, calls } = makeFetch();
  const body = frame(concat(varintField(1, 42), varintField(7, 1)));
  const res = await call(request('GetThreadPostsEx', { body }), { fetchImpl });
  assert.equal(res.status, 200);
  assert.deepEqual(new Uint8Array(calls[0].init.body), body);
});
