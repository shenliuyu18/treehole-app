import { desktopHttpFetch } from '../../../shims/http-fetch';
export class ApiError extends Error {
  code: number;

  constructor(message: string, code = -1) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

const FRAME_HEADER_SIZE = 5;
const TRAILER_FLAG = 0x80;

export function encodeFrame(payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(FRAME_HEADER_SIZE + payload.byteLength);
  const view = new DataView(out.buffer);
  view.setUint8(0, 0);
  view.setUint32(1, payload.byteLength, false);
  out.set(payload, FRAME_HEADER_SIZE);
  return out;
}

function decodeUtf8(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if (b0 >= 0xc0 && b0 < 0xe0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if (b0 >= 0xe0 && b0 < 0xf0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if (b0 >= 0xf0 && b0 < 0xf8 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      let code = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      code -= 0x10000;
      out += String.fromCharCode(0xd800 + (code >> 10), 0xdc00 + (code & 0x3ff));
    }
  }
  return out;
}

function parseTrailerText(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

export interface ParsedFrames {
  data: Uint8Array[];
  trailers: Record<string, string>;
}

export function parseFrames(buf: Uint8Array): ParsedFrames {
  const data: Uint8Array[] = [];
  const trailers: Record<string, string> = {};
  let pos = 0;
  while (pos < buf.byteLength) {
    if (buf.byteLength - pos < FRAME_HEADER_SIZE) {
      throw new ApiError('truncated gRPC-Web frame header');
    }
    const view = new DataView(buf.buffer, buf.byteOffset + pos, FRAME_HEADER_SIZE);
    const flags = view.getUint8(0);
    const len = view.getUint32(1, false);
    const start = pos + FRAME_HEADER_SIZE;
    const end = start + len;
    if (end > buf.byteLength) {
      throw new ApiError('truncated gRPC-Web frame payload');
    }
    const payload = buf.subarray(start, end);
    if (flags & TRAILER_FLAG) {
      Object.assign(trailers, parseTrailerText(decodeUtf8(payload)));
    } else {
      data.push(payload);
    }
    pos = end;
  }
  return { data, trailers };
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export interface UnaryOptions {
  token?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface GrpcWebTransportOptions {
  host: string;
  fetchImpl?: typeof fetch;
  defaultTimeoutMs?: number;
}

export class GrpcWebTransport {
  readonly host: string;
  private readonly fetchImpl: typeof fetch;
  private readonly defaultTimeoutMs: number;

  constructor(options: GrpcWebTransportOptions) {
    this.host = options.host.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? ((input: unknown, init?: unknown) => desktopHttpFetch(input as string, init as RequestInit));
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 15000;
  }

  async unary(method: string, body: Uint8Array, opts: UnaryOptions = {}): Promise<Uint8Array> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, opts.timeoutMs ?? this.defaultTimeoutMs);
    const onAbort = () => controller.abort();
    if (opts.signal) {
      if (opts.signal.aborted) controller.abort();
      else opts.signal.addEventListener('abort', onAbort);
    }
    try {
      const headers: Record<string, string> = {
        'content-type': 'application/grpc-web+proto',
        'x-grpc-web': '1',
        'x-user-agent': 'grpc-web-javascript/0.1',
        accept: 'application/grpc-web+proto',
      };
      if (opts.token) headers.authorization = opts.token;

      const res = await this.fetchImpl(`${this.host}/model.TreeHole/${method}`, {
        method: 'POST',
        headers,
        body: encodeFrame(body) as unknown as BodyInit,
        signal: controller.signal,
      });
      const raw = new Uint8Array(await res.arrayBuffer());
      let frames: ParsedFrames | null = null;
      try {
        frames = parseFrames(raw);
      } catch {
        frames = null;
      }
      const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      const grpcContentType = contentType === 'application/grpc-web+proto' || contentType === 'application/grpc-web';
      const statusRaw = res.headers.get('grpc-status') ?? frames?.trailers['grpc-status'];
      const messageRaw = res.headers.get('grpc-message') ?? frames?.trailers['grpc-message'] ?? '';

      if (statusRaw != null && statusRaw !== '') {
        const code = Number.parseInt(statusRaw, 10);
        if (code !== 0 && !Number.isNaN(code)) {
          const message = safeDecodeURIComponent(messageRaw) || 'request failed';
          throw new ApiError(message, code);
        }
      }
      if (!res.ok) {
        // Non-gRPC HTTP errors (e.g. the guest proxy's 503/429 JSON body)
        // carry a machine-readable error code; surface it as the message so
        // callers can map it to user-facing copy. Code stays the HTTP status.
        let detail = '';
        if (!grpcContentType && contentType.includes('json')) {
          try {
            const parsed = JSON.parse(decodeUtf8(raw)) as { error?: unknown; message?: unknown };
            if (typeof parsed.error === 'string') detail = parsed.error;
            else if (typeof parsed.message === 'string') detail = parsed.message;
          } catch {
            detail = '';
          }
        }
        throw new ApiError(detail || `HTTP ${res.status}`, res.status);
      }
      return frames?.data[0] ?? new Uint8Array(0);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (controller.signal.aborted) {
        if (timedOut) throw new ApiError('请求超时', -1);
        throw new ApiError('请求已取消', -1);
      }
      throw new ApiError(err instanceof Error ? err.message : 'network error', -1);
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    }
  }
}
