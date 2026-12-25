/**
 * Desktop stand-in for expo-secure-store (mobile uses iOS Keychain /
 * Android Keystore). Values are AES-GCM encrypted with a non-extractable
 * WebCrypto key kept in IndexedDB; ciphertext lives in a tauri-plugin-store
 * file under the app data directory (localStorage only in browser preview).
 *
 * This removes plaintext tokens from WebView localStorage and casual disk
 * scraping, but it is not a system keychain: a local attacker with full
 * file access to the app profile could still attack the stored key. A real
 * OS-keychain backend would need a Rust plugin (e.g. keyring) — see
 * desktop/README.md.
 */

const DB_NAME = 'treehole-secure';
const KEY_ID = 'aes-gcm-key';
const STORE_FILE = 'secure-store.json';
const LS_PREFIX = 'treehole-secure:';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
}

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadOrCreateKey(): Promise<CryptoKey> {
  const db = await idbOpen();
  try {
    const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const req = db.transaction('keys', 'readonly').objectStore('keys').get(KEY_ID);
      req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
      req.onerror = () => reject(req.error);
    });
    if (existing) return existing;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').put(key, KEY_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return key;
  } finally {
    db.close();
  }
}

let keyPromise: Promise<CryptoKey> | null = null;
function getKey(): Promise<CryptoKey> {
  keyPromise ??= loadOrCreateKey();
  return keyPromise;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function encrypt(value: string): Promise<string> {
  const key = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(value));
  return `v1:${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

async function decrypt(stored: string): Promise<string | null> {
  if (!stored.startsWith('v1:')) return null;
  const [ivB64, cipherB64] = stored.slice(3).split('.');
  if (!ivB64 || !cipherB64) return null;
  try {
    const key = await getKey();
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(ivB64) as BufferSource },
      key,
      fromBase64(cipherB64) as BufferSource,
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

interface CipherStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

let storePromise: Promise<CipherStore> | null = null;
function cipherStore(): Promise<CipherStore> {
  storePromise ??= (async () => {
    if (isTauriRuntime()) {
      const { load } = await import('@tauri-apps/plugin-store');
      const store = await load(STORE_FILE, { autoSave: false, defaults: {} });
      return {
        async get(key) {
          const value = await store.get<string>(key);
          return typeof value === 'string' ? value : null;
        },
        async set(key, value) {
          await store.set(key, value);
          await store.save();
        },
        async delete(key) {
          await store.delete(key);
          await store.save();
        },
      };
    }
    // Browser preview fallback (vite dev without the Tauri shell).
    return {
      async get(key) {
        try { return window.localStorage.getItem(LS_PREFIX + key); } catch { return null; }
      },
      async set(key, value) {
        window.localStorage.setItem(LS_PREFIX + key, value);
      },
      async delete(key) {
        try { window.localStorage.removeItem(LS_PREFIX + key); } catch { /* ignore */ }
      },
    };
  })();
  return storePromise;
}

export async function isAvailableAsync(): Promise<boolean> {
  return typeof crypto !== 'undefined' && !!crypto.subtle && typeof indexedDB !== 'undefined';
}

export async function getItemAsync(key: string): Promise<string | null> {
  const stored = await (await cipherStore()).get(key);
  return stored === null ? null : decrypt(stored);
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  await (await cipherStore()).set(key, await encrypt(value));
}

export async function deleteItemAsync(key: string): Promise<void> {
  await (await cipherStore()).delete(key);
}

export default { isAvailableAsync, getItemAsync, setItemAsync, deleteItemAsync };
