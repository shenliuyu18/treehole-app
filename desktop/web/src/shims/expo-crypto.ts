export function getRandomValues(array: Uint8Array): Uint8Array {
  return globalThis.crypto.getRandomValues(array as Uint8Array<ArrayBuffer>);
}
export async function getRandomBytesAsync(byteCount: number): Promise<Uint8Array> {
  return globalThis.crypto.getRandomValues(new Uint8Array(byteCount));
}
export function randomUUID(): string {
  return globalThis.crypto.randomUUID();
}
