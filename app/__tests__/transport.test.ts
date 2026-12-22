import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, GrpcWebTransport, encodeFrame, parseFrames } from '../src/grpc/transport';
import { TreeHoleClient } from '../src/grpc/client';
import { encodeMessage, decodeMessage } from '../src/grpc/proto';
import type { ThreadsResponse } from '../src/grpc/types';

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function trailerFrame(text: string): Uint8Array {
  const payload = new TextEncoder().encode(text);
  const out = new Uint8Array(5 + payload.byteLength);
  out[0] = 0x80;
  new DataView(out.buffer).setUint32(1, payload.byteLength, false);
  out.set(payload, 5);
  return out;
}

function grpcResponse(payload: Uint8Array, trailer = 'grpc-status:0\r\ngrpc-message:\r\n'): Uint8Array {
  return concat(encodeFrame(payload), trailerFrame(trailer));
}

test('encodeFrame prefixes 5-byte header', () => {
  assert.deepEqual(Array.from(encodeFrame(new Uint8Array([1, 2, 3]))), [0, 0, 0, 0, 3, 1, 2, 3]);
});

test('parseFrames splits data and trailer frames', () => {
  const buf = grpcResponse(new Uint8Array([9, 8]), 'grpc-status:7\r\ngrpc-message:permission%20denied\r\n');
  const parsed = parseFrames(buf);
  assert.equal(parsed.data.length, 1);
  assert.deepEqual(Array.from(parsed.data[0]), [9, 8]);
  assert.equal(parsed.trailers['grpc-status'], '7');
  assert.equal(parsed.trailers['grpc-message'], 'permission%20denied');
});

test('transport sends headers, auth token and returns payload', async () => {
  const seen: { url: string; headers: Record<string, string>; body: Uint8Array }[] = [];
  const mockFetch: typeof fetch = async (url, init) => {
    seen.push({
      url: String(url),
      headers: init?.headers as Record<string, string>,
      body: init?.body as Uint8Array,
    });
    return new Response(grpcResponse(new Uint8Array([7, 7])) as unknown as BodyInit, {
      status: 200,
      headers: { 'content-type': 'application/grpc-web+proto' },
    });
  };
  const transport = new GrpcWebTransport({ host: 'https://example.test/', fetchImpl: mockFetch });
  const out = await transport.unary('Ping', new Uint8Array([1]), { token: 'tok-1' });
  assert.deepEqual(Array.from(out), [7, 7]);
  assert.equal(seen[0].url, 'https://example.test/model.TreeHole/Ping');
  assert.equal(seen[0].headers.authorization, 'tok-1');
  assert.equal(seen[0].headers['x-grpc-web'], '1');
  assert.equal(seen[0].headers['content-type'], 'application/grpc-web+proto');
  assert.deepEqual(Array.from(seen[0].body), [0, 0, 0, 0, 1, 1]);
});

test('transport maps grpc trailer errors to ApiError', async () => {
  const mockFetch: typeof fetch = async () =>
    new Response(grpcResponse(new Uint8Array(0), 'grpc-status:16\r\ngrpc-message:invalid%20token\r\n') as unknown as BodyInit, {
      status: 200,
      headers: { 'content-type': 'application/grpc-web+proto' },
    });
  const transport = new GrpcWebTransport({ host: 'https://example.test', fetchImpl: mockFetch });
  await assert.rejects(
    () => transport.unary('GetProfile', new Uint8Array(0)),
    (err: unknown) => err instanceof ApiError && err.code === 16 && err.message.includes('invalid token'),
  );
});

test('transport maps HTTP errors to ApiError', async () => {
  const mockFetch: typeof fetch = async () =>
    new Response('bad gateway', { status: 502, headers: { 'content-type': 'text/html' } });
  const transport = new GrpcWebTransport({ host: 'https://example.test', fetchImpl: mockFetch });
  await assert.rejects(
    () => transport.unary('Ping', new Uint8Array(0)),
    (err: unknown) => err instanceof ApiError && err.code === 502,
  );
});

test('client decodes ThreadsResponse from GetLatestThreads', async () => {
  const payload = encodeMessage('ThreadsResponse', {
    threads: [{ model: { id: '10' }, title: 'first', lastReplyAt: '1700000000000' }],
  });
  const mockFetch: typeof fetch = async () =>
    new Response(grpcResponse(payload) as unknown as BodyInit, {
      status: 200,
      headers: { 'content-type': 'application/grpc-web+proto' },
    });
  const client = new TreeHoleClient(new GrpcWebTransport({ host: 'https://example.test', fetchImpl: mockFetch }));
  const res = await client.getLatestThreads({ last: '0', size: 20 }, { token: 't' });
  const threads = res as ThreadsResponse;
  assert.equal(threads.threads?.[0].model?.id, '10');
  assert.equal(threads.threads?.[0].title, 'first');
  assert.equal(threads.threads?.[0].lastReplyAt, '1700000000000');
  // sanity: round-trip of the payload itself
  assert.equal(decodeMessage<ThreadsResponse>('ThreadsResponse', payload).threads?.length, 1);
});
