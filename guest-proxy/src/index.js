// treehole-app guest-mode read-only proxy (Cloudflare Worker).
//
// The app in guest mode points its gRPC-Web base URL at this Worker and sends
// no token. The Worker holds the account token in the TREEHOLE_TOKEN secret,
// only forwards an allowlist of read methods, rate-limits per IP, caches
// responses, and never logs the token, request bodies, or content.
//
// Design: ~/workspace/your_files/treehole游客模式只读代理方案.md (§3-§5).

export const UPSTREAM_BASE = 'https://proxy.treehole.qaq.ac.cn';
export const MAX_BODY_BYTES = 64 * 1024;

// Read-only allowlist. Everything else (writes, personal data, login,
// SearchThreads in the MVP) is rejected with 403 and never forwarded.
export const ALLOWED_METHODS = new Set([
  'Ping',
  'GetSiteConfig',
  'GetAllCategories',
  'GetAllTags',
  'GetBrowsableTags',
  'GetLatestThreads',
  'GetHottestThreads',
  'GetThread',
  'GetThreadPostsEx',
  'GetPost',
  'GetThreadUserIdentities',
]);

// Cache TTL in seconds per method; methods absent here are not cached
// (Ping, GetThreadUserIdentities).
export const CACHE_TTL_SECONDS = {
  GetSiteConfig: 3600,
  GetAllCategories: 3600,
  GetAllTags: 3600,
  GetBrowsableTags: 3600,
  GetHottestThreads: 60,
  GetLatestThreads: 30,
  GetThread: 45,
  GetThreadPostsEx: 45,
  GetPost: 45,
};

const GRPC_WEB_CONTENT_TYPES = new Set([
  'application/grpc-web+proto',
  'application/grpc-web',
]);

// Headers copied from the guest request to the upstream request. The client's
// own authorization/cookie/etc. are deliberately not in this list.
const FORWARDED_HEADERS = ['content-type', 'x-grpc-web', 'x-user-agent', 'accept'];

// Response headers copied back to the guest. Allowlist, not blocklist: a
// buggy/compromised upstream echoing the injected authorization header (or
// setting cookies) must not hand the token back to guests. These three are
// all the app transport reads (app/src/grpc/transport.ts). Applied to cache
// hits too, so entries cached before this allowlist cannot leak either.
const ALLOWED_RESPONSE_HEADERS = ['content-type', 'grpc-status', 'grpc-message'];

function allowlistedResponseHeaders(headers) {
  const out = new Headers();
  for (const name of ALLOWED_RESPONSE_HEADERS) {
    const value = headers.get(name);
    if (value !== null) out.set(name, value);
  }
  return out;
}

const FRAME_HEADER_SIZE = 5;
const TRAILER_FLAG = 0x80;

// PostsQueryRequest.shouldStatistic is field 7, type bool (wire type 0).
// Confirmed in app/proto/treehole.proto and app/src/grpc/schema.json.
// Only GetThread uses PostsQueryRequest; PostsQueryRequestEx (GetThreadPostsEx)
// has a different field 7 (direction), so the rewrite applies to GetThread only.
const SHOULD_STATISTIC_FIELD = 7n;

function jsonError(status, error, extraHeaders = {}) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json', ...extraHeaders },
  });
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- protobuf minimal field stripping (for shouldStatistic) -----------------

// Reads a varint at pos. Returns { value: BigInt, next } or null if truncated
// or overlong (>10 bytes).
function readVarint(buf, pos) {
  let value = 0n;
  let shift = 0n;
  for (let i = 0; i < 10; i++) {
    if (pos >= buf.length) return null;
    const byte = buf[pos++];
    value |= BigInt(byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value, next: pos };
    shift += 7n;
  }
  return null;
}

// Returns the offset just past the value of a field with the given wire type,
// or null if the value is truncated / the wire type is unsupported (groups).
function skipValue(buf, pos, wireType) {
  switch (wireType) {
    case 0: {
      const r = readVarint(buf, pos);
      return r ? r.next : null;
    }
    case 1:
      return pos + 8 <= buf.length ? pos + 8 : null;
    case 5:
      return pos + 4 <= buf.length ? pos + 4 : null;
    case 2: {
      const r = readVarint(buf, pos);
      if (!r) return null;
      const len = Number(r.value);
      if (!Number.isSafeInteger(len) || r.next + len > buf.length) return null;
      return r.next + len;
    }
    default:
      return null;
  }
}

// Removes every occurrence of `fieldNumber` from a protobuf message, keeping
// all other fields byte-identical. Returns null if the message cannot be
// parsed, so callers can refuse to forward something they could not inspect.
export function stripProtoField(payload, fieldNumber) {
  const chunks = [];
  let pos = 0;
  while (pos < payload.length) {
    const fieldStart = pos;
    const tag = readVarint(payload, pos);
    if (!tag) return null;
    const field = tag.value >> 3n;
    const wireType = Number(tag.value & 7n);
    if (field === 0n) return null;
    const valueEnd = skipValue(payload, tag.next, wireType);
    if (valueEnd === null) return null;
    if (field !== fieldNumber) chunks.push(payload.subarray(fieldStart, valueEnd));
    pos = valueEnd;
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

// Forces shouldStatistic=false in a gRPC-Web GetThread request by deleting
// field 7 from each data frame (proto3 default false). Trailer frames pass
// through unchanged. Returns the rewritten frame bytes, or null if the body
// is not a parseable gRPC-Web frame sequence with at least one data frame.
export function stripShouldStatistic(frameBytes) {
  const frames = [];
  let pos = 0;
  let sawDataFrame = false;
  while (pos < frameBytes.length) {
    if (frameBytes.length - pos < FRAME_HEADER_SIZE) return null;
    const flags = frameBytes[pos];
    const len =
      frameBytes[pos + 1] * 0x1000000 +
      frameBytes[pos + 2] * 0x10000 +
      frameBytes[pos + 3] * 0x100 +
      frameBytes[pos + 4];
    const start = pos + FRAME_HEADER_SIZE;
    const end = start + len;
    if (end > frameBytes.length) return null;
    const payload = frameBytes.subarray(start, end);
    if (flags & TRAILER_FLAG) {
      frames.push(frameBytes.subarray(pos, end));
    } else {
      sawDataFrame = true;
      const stripped = stripProtoField(payload, SHOULD_STATISTIC_FIELD);
      if (stripped === null) return null;
      const frame = new Uint8Array(FRAME_HEADER_SIZE + stripped.length);
      frame[0] = flags & ~TRAILER_FLAG;
      frame[1] = (stripped.length >>> 24) & 0xff;
      frame[2] = (stripped.length >>> 16) & 0xff;
      frame[3] = (stripped.length >>> 8) & 0xff;
      frame[4] = stripped.length & 0xff;
      frame.set(stripped, FRAME_HEADER_SIZE);
      frames.push(frame);
    }
    pos = end;
  }
  if (!sawDataFrame) return null;
  const total = frames.reduce((n, f) => n + f.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const frame of frames) {
    out.set(frame, offset);
    offset += frame.length;
  }
  return out;
}

// Extracts grpc-status from the trailer frame of a gRPC-Web response body.
// Returns the raw string value, or null if absent/unparseable.
export function grpcStatusFromTrailers(frameBytes) {
  let pos = 0;
  while (pos + FRAME_HEADER_SIZE <= frameBytes.length) {
    const flags = frameBytes[pos];
    const len =
      frameBytes[pos + 1] * 0x1000000 +
      frameBytes[pos + 2] * 0x10000 +
      frameBytes[pos + 3] * 0x100 +
      frameBytes[pos + 4];
    const start = pos + FRAME_HEADER_SIZE;
    const end = start + len;
    if (end > frameBytes.length) return null;
    if (flags & TRAILER_FLAG) {
      const text = new TextDecoder().decode(frameBytes.subarray(start, end));
      for (const line of text.split(/\r?\n/)) {
        const idx = line.indexOf(':');
        if (idx <= 0) continue;
        if (line.slice(0, idx).trim().toLowerCase() === 'grpc-status') {
          return line.slice(idx + 1).trim();
        }
      }
      return null;
    }
    pos = end;
  }
  return null;
}

// --- request handling --------------------------------------------------------

async function handle(request, env, ctx, deps) {
  const url = new URL(request.url);
  const match = /^\/model\.TreeHole\/([A-Za-z]+)$/.exec(url.pathname);
  if (!match) return { response: jsonError(404, 'not_found'), method: null };
  const method = match[1];

  if (!ALLOWED_METHODS.has(method)) {
    return { response: jsonError(403, 'forbidden'), method };
  }
  if (request.method !== 'POST') {
    return {
      response: jsonError(405, 'method_not_allowed', { allow: 'POST' }),
      method,
    };
  }
  const contentType = (request.headers.get('content-type') ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!GRPC_WEB_CONTENT_TYPES.has(contentType)) {
    return { response: jsonError(415, 'unsupported_media_type'), method };
  }
  const declaredLength = Number.parseInt(request.headers.get('content-length') ?? '', 10);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return { response: jsonError(413, 'payload_too_large'), method };
  }
  let body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength > MAX_BODY_BYTES) {
    return { response: jsonError(413, 'payload_too_large'), method };
  }

  // Per-IP rate limit (Workers Rate Limiting binding). Absent binding (local
  // tests) skips the check; a binding error fails open so a misconfiguration
  // degrades to no limiting instead of taking guest mode down.
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const limiter = env.RATE_LIMITER;
  if (limiter && typeof limiter.limit === 'function') {
    try {
      const { success } = await limiter.limit({ key: ip });
      if (!success) {
        return {
          response: jsonError(429, 'rate_limited', { 'retry-after': '60' }),
          method,
        };
      }
    } catch {
      // fail open, see above
    }
  }

  // No secret configured (never set, deleted as a kill switch, or token
  // rotation pending): degrade instead of forwarding without a token.
  // Checked before the cache so deleting the secret stops guest mode
  // immediately, cached entries notwithstanding.
  const token = typeof env.TREEHOLE_TOKEN === 'string' ? env.TREEHOLE_TOKEN.trim() : '';
  if (!token) {
    return { response: jsonError(503, 'guest_unavailable'), method };
  }

  // Guest browsing must not count toward the account's view statistics.
  // If the body cannot be parsed we refuse rather than forward uninspected.
  if (method === 'GetThread') {
    const rewritten = stripShouldStatistic(body);
    if (rewritten === null) {
      return { response: jsonError(400, 'bad_request'), method };
    }
    body = rewritten;
  }

  const ttl = CACHE_TTL_SECONDS[method] ?? 0;
  const cache =
    deps.cache !== undefined ? deps.cache : globalThis.caches?.default ?? null;
  let cacheKey = null;
  if (ttl > 0 && cache) {
    const bodyHash = await sha256Hex(body);
    cacheKey = new Request(
      `https://guest-proxy-cache.invalid/model.TreeHole/${method}/${bodyHash}`,
    );
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const headers = allowlistedResponseHeaders(hit.headers);
        const hitBody = await hit.arrayBuffer();
        return { response: new Response(hitBody, { status: hit.status, headers }), method };
      }
    } catch {
      // cache read failure: fall through to upstream
    }
  }

  const upstreamHeaders = new Headers();
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) upstreamHeaders.set(name, value);
  }
  // Bare token, no Bearer prefix (matches app/src/grpc/transport.ts).
  upstreamHeaders.set('authorization', token);

  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  let upstream;
  try {
    upstream = await fetchImpl(`${UPSTREAM_BASE}/model.TreeHole/${method}`, {
      method: 'POST',
      headers: upstreamHeaders,
      body,
    });
  } catch {
    return { response: jsonError(502, 'bad_gateway'), method };
  }

  const responseBody = new Uint8Array(await upstream.arrayBuffer());
  const grpcStatus =
    upstream.headers.get('grpc-status') ?? grpcStatusFromTrailers(responseBody);

  // Token expired/revoked upstream: surface the guest degradation contract
  // instead of leaking an auth error the guest app would misread as
  // "you need to log in".
  if (grpcStatus !== null && Number.parseInt(grpcStatus, 10) === 16) {
    return { response: jsonError(503, 'guest_unavailable'), method };
  }

  // Allowlist only (see ALLOWED_RESPONSE_HEADERS): framing headers such as
  // content-length/content-encoding are dropped with everything else, and
  // the runtime recomputes them for the fully-read body.
  const responseHeaders = allowlistedResponseHeaders(upstream.headers);
  const nullBodyStatus = [204, 205, 304].includes(upstream.status);
  const response = new Response(nullBodyStatus ? null : responseBody, {
    status: upstream.status,
    headers: responseHeaders,
  });

  const grpcOk = grpcStatus === null || Number.parseInt(grpcStatus, 10) === 0;
  if (cacheKey && upstream.status === 200 && grpcOk) {
    const storedHeaders = new Headers(responseHeaders);
    storedHeaders.set('cache-control', `public, max-age=${ttl}`);
    storedHeaders.delete('set-cookie');
    const stored = new Response(responseBody, {
      status: upstream.status,
      headers: storedHeaders,
    });
    const put = cache.put(cacheKey, stored).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put);
    else await put;
  }

  return { response, method };
}

// deps is for tests: { fetchImpl, cache } (cache: null disables caching).
export async function handleRequest(request, env = {}, ctx = null, deps = {}) {
  const started = Date.now();
  const { response, method } = await handle(request, env, ctx, deps);
  // Log only method/status/duration/hashed IP. Never the token, body, or
  // content. Method is allowlist-shaped already (letters only) or null.
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipHash = (await sha256Hex(new TextEncoder().encode(ip))).slice(0, 16);
  console.log(
    JSON.stringify({
      method,
      status: response.status,
      ms: Date.now() - started,
      ip: ipHash,
    }),
  );
  return response;
}

export default {
  fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  },
};
