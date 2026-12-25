import * as SecureStore from 'expo-secure-store';
import { chunkKey, chunkValue, manifestFor, parseManifest } from '../utils/sessionStorage';

/**
 * Chunked secure key-value storage for secrets (session token).
 * Mobile: expo-secure-store (iOS Keychain / Android Keystore-backed).
 * Desktop: the same import is aliased to an encrypted-store shim
 * (desktop/web/src/shims/expo-secure-store.ts).
 * There is deliberately no plaintext fallback: if secure storage fails,
 * the value simply is not persisted.
 */

export async function secureGet(key: string): Promise<string | null> {
  try {
    const manifest = await SecureStore.getItemAsync(key);
    const count = parseManifest(manifest);
    if (count === null) return manifest; // legacy/plain value or absent
    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const part = await SecureStore.getItemAsync(chunkKey(key, i));
      if (part === null) return null; // incomplete write; treat as absent
      parts.push(part);
    }
    return parts.join('');
  } catch {
    return null;
  }
}

export async function secureSet(key: string, value: string): Promise<boolean> {
  try {
    const chunks = chunkValue(value);
    const previous = parseManifest(await SecureStore.getItemAsync(key).catch(() => null)) ?? 0;
    for (let i = 0; i < chunks.length; i += 1) {
      await SecureStore.setItemAsync(chunkKey(key, i), chunks[i]);
    }
    await SecureStore.setItemAsync(key, manifestFor(chunks.length));
    // Remove stale chunks from a previously longer value.
    for (let i = chunks.length; i < previous; i += 1) {
      await SecureStore.deleteItemAsync(chunkKey(key, i)).catch(() => undefined);
    }
    return true;
  } catch {
    return false;
  }
}

export async function secureDelete(key: string): Promise<void> {
  try {
    const count = parseManifest(await SecureStore.getItemAsync(key).catch(() => null)) ?? 0;
    await SecureStore.deleteItemAsync(key).catch(() => undefined);
    for (let i = 0; i < count; i += 1) {
      await SecureStore.deleteItemAsync(chunkKey(key, i)).catch(() => undefined);
    }
  } catch {
    // ignore
  }
}
