import JSEncrypt from 'jsencrypt';

const PEM_BLOCK_RE = /-----BEGIN (?:RSA )?(?:PUBLIC|PRIVATE) KEY-----[\s\S]*?-----END (?:RSA )?(?:PUBLIC|PRIVATE) KEY-----/g;
const BASE64_RE = /^[A-Za-z0-9+/=]+$/;
export const CIPHER_CANDIDATE_MIN_LEN = 120;

export function normalizePem(input: string, kind: 'PUBLIC' | 'PRIVATE'): string | null {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return null;
  if (/-----BEGIN (?:RSA )?(?:PUBLIC|PRIVATE) KEY-----/.test(trimmed)) {
    const match = trimmed.match(PEM_BLOCK_RE);
    return match ? match[0].trim() : null;
  }
  const compact = trimmed.replace(/\s+/g, '');
  if (!compact || !BASE64_RE.test(compact)) return null;
  const label = kind === 'PUBLIC' ? 'PUBLIC KEY' : 'RSA PRIVATE KEY';
  const body = (compact.match(/.{1,64}/g) ?? []).join('\n');
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----`;
}

export function generateKeyPair(bits = 2048): { publicKey: string; privateKey: string } {
  const encryptor = new JSEncrypt({ default_key_size: String(bits) });
  const publicKey = String(encryptor.getPublicKey() ?? '');
  const privateKey = String(encryptor.getPrivateKey() ?? '');
  if (!publicKey.includes('BEGIN PUBLIC KEY') || !privateKey.includes('PRIVATE KEY')) {
    throw new Error('密钥生成失败');
  }
  return { publicKey, privateKey };
}

export function publicKeyFromPrivate(privatePem: string): string | null {
  const pem = normalizePem(privatePem, 'PRIVATE');
  if (!pem) return null;
  try {
    const encryptor = new JSEncrypt();
    encryptor.setPrivateKey(pem);
    const publicKey = String(encryptor.getPublicKey() ?? '');
    return publicKey.includes('BEGIN PUBLIC KEY') ? publicKey : null;
  } catch {
    return null;
  }
}

export function encryptWithPublicKey(publicPem: string, plaintext: string): string {
  const pem = normalizePem(publicPem, 'PUBLIC');
  if (!pem) throw new Error('未识别到有效的 RSA 公钥。');
  if (!plaintext) throw new Error('请输入要加密的明文。');
  const encryptor = new JSEncrypt();
  encryptor.setPublicKey(pem);
  const cipher = encryptor.encrypt(plaintext);
  if (typeof cipher !== 'string' || !cipher) {
    throw new Error('加密失败，请检查公钥格式或明文长度。');
  }
  return cipher;
}

export function decryptWithPrivateKey(privatePem: string, cipherBase64: string): string | null {
  const pem = normalizePem(privatePem, 'PRIVATE');
  const compact = (cipherBase64 ?? '').replace(/\s+/g, '');
  if (!pem || !compact) return null;
  try {
    const encryptor = new JSEncrypt();
    encryptor.setPrivateKey(pem);
    const plain = encryptor.decrypt(compact);
    return typeof plain === 'string' ? plain : null;
  } catch {
    return null;
  }
}

export function findPemBlocks(text: string): string[] {
  const matches = (text ?? '').match(PEM_BLOCK_RE) ?? [];
  return Array.from(new Set(matches.map((m) => m.trim())));
}

export function findPublicKeyBlocks(text: string): string[] {
  return findPemBlocks(text).filter((block) => block.includes('PUBLIC KEY'));
}

export function findCipherCandidates(text: string): string[] {
  const stripped = (text ?? '').replace(PEM_BLOCK_RE, '\n');
  const matches = stripped.match(/[A-Za-z0-9+/=]{120,}/g) ?? [];
  return Array.from(new Set(matches));
}

export function publicKeyBits(publicPem: string): number | null {
  const pem = normalizePem(publicPem, 'PUBLIC');
  if (!pem) return null;
  const b64 = pem
    .replace(/-----BEGIN [^-]+-----/, '')
    .replace(/-----END [^-]+-----/, '')
    .replace(/\s+/g, '');
  const bytes = base64ToBytes(b64);
  if (!bytes || bytes.length < 32) return null;
  // SubjectPublicKeyInfo DER: parse the BIT STRING that holds RSAPublicKey SEQUENCE (modulus INTEGER first)
  const bitStringIndex = findTag(bytes, 0x03, 0);
  if (bitStringIndex < 0) return null;
  let pos = bitStringIndex + 1;
  const len = readDerLength(bytes, pos);
  if (!len) return null;
  pos = len.next;
  if (bytes[pos] !== 0x00) return null; // unused bits
  pos += 1;
  if (bytes[pos] !== 0x30) return null;
  const seqLen = readDerLength(bytes, pos + 1);
  if (!seqLen) return null;
  pos = seqLen.next;
  if (bytes[pos] !== 0x02) return null;
  const intLen = readDerLength(bytes, pos + 1);
  if (!intLen) return null;
  let start = intLen.next;
  let size = intLen.length;
  if (bytes[start] === 0x00) {
    start += 1;
    size -= 1;
  }
  return size * 8;
}

function findTag(bytes: Uint8Array, tag: number, from: number): number {
  for (let i = from; i < bytes.length; i++) if (bytes[i] === tag) return i;
  return -1;
}

function readDerLength(bytes: Uint8Array, pos: number): { length: number; next: number } | null {
  if (pos >= bytes.length) return null;
  const first = bytes[pos];
  if (first < 0x80) return { length: first, next: pos + 1 };
  const count = first & 0x7f;
  if (count === 0 || count > 4 || pos + count >= bytes.length) return null;
  let length = 0;
  for (let i = 0; i < count; i++) length = (length << 8) | bytes[pos + 1 + i];
  return { length, next: pos + 1 + count };
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}
