const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToBytes(input: string): Uint8Array {
  const clean = (input ?? '').replace(/[^A-Za-z0-9+/=]/g, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    if (ch === '=') break;
    const idx = B64.indexOf(ch);
    if (idx < 0) continue;
    buffer = ((buffer << 6) | idx) & 0xffffff;
    bits += 6;
    while (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

export function nanosToMs(nanos?: string | number | null): number {
  if (nanos === undefined || nanos === null || nanos === '') return 0;
  try {
    return Number(BigInt(nanos) / 1000000n);
  } catch {
    return 0;
  }
}
