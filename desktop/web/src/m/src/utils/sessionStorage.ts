/**
 * Pure helpers for persisting the session token in secure storage
 * (expo-secure-store on mobile: iOS Keychain / Android Keystore; an
 * encrypted store shim on desktop). Kept free of platform imports so the
 * migration/chunking logic is unit-testable.
 *
 * Secure-store values can be size-limited (historically ~2KB on iOS), so
 * values are chunked: `<key>` holds a small manifest `v1:<count>` and the
 * payload lives in `<key>.0`, `<key>.1`, …
 */

export const SECURE_CHUNK_SIZE = 1500;
const MANIFEST_RE = /^v1:(\d+)$/;

export function chunkValue(value: string, size = SECURE_CHUNK_SIZE): string[] {
  if (value.length === 0) return [''];
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += size) chunks.push(value.slice(i, i + size));
  return chunks;
}

export function manifestFor(count: number): string {
  return `v1:${count}`;
}

/** Chunk count from a manifest value, or null when it is not a manifest. */
export function parseManifest(raw: string | null): number | null {
  if (!raw) return null;
  const m = MANIFEST_RE.exec(raw);
  return m ? Number(m[1]) : null;
}

export function chunkKey(key: string, index: number): string {
  return `${key}.${index}`;
}

export interface HydrationPlan {
  /** Token to use for this session, if any. */
  token: string | null;
  /** Legacy plaintext copy should be moved into secure storage. */
  migrateLegacy: boolean;
  /** Legacy plaintext copy should be deleted either way. */
  clearLegacy: boolean;
}

/**
 * Decide hydration from the secure-store token and the legacy AsyncStorage
 * plaintext token (pre-secure-storage installs). Secure storage wins; a
 * legacy-only token is migrated once and the plaintext copy always removed
 * so no readable token remains in AsyncStorage/localStorage.
 */
export function planTokenHydration(secureToken: string | null, legacyToken: string | null): HydrationPlan {
  if (secureToken) return { token: secureToken, migrateLegacy: false, clearLegacy: !!legacyToken };
  if (legacyToken) return { token: legacyToken, migrateLegacy: true, clearLegacy: true };
  return { token: null, migrateLegacy: false, clearLegacy: false };
}
