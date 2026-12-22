import * as Crypto from 'expo-crypto';

const g = globalThis as unknown as Record<string, unknown>;

if (typeof g.self === 'undefined') g.self = globalThis;
if (typeof g.window === 'undefined') g.window = globalThis;

const cryptoObj = (g.crypto as { getRandomValues?: (array: Uint8Array) => Uint8Array } | undefined) ?? {};
if (typeof cryptoObj.getRandomValues !== 'function') {
  cryptoObj.getRandomValues = ((array: Uint8Array) => Crypto.getRandomValues(array)) as (array: Uint8Array) => Uint8Array;
}
g.crypto = cryptoObj;
