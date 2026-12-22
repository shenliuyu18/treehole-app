import test from 'node:test';
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import {
  generateKeyPair,
  encryptWithPublicKey,
  decryptWithPrivateKey,
  publicKeyFromPrivate,
  normalizePem,
  findCipherCandidates,
  findPublicKeyBlocks,
  publicKeyBits,
} from '../src/rsa/crypto';
import { createKeyRecord, parseKeyRecords, serializeKeyRecords } from '../src/rsa/keys';

test('jsencrypt keygen round-trips and interoperates with Node PKCS#1 v1.5', () => {
  const { publicKey, privateKey } = generateKeyPair(1024);
  const plain = '亦可赛艇 RSA 测试';
  // ours -> node
  const ourCipher = encryptWithPublicKey(publicKey, plain);
  const nodePlain = nodeCrypto.privateDecrypt(
    { key: privateKey, padding: nodeCrypto.constants.RSA_PKCS1_PADDING },
    Buffer.from(ourCipher, 'base64'),
  );
  assert.equal(nodePlain.toString('utf8'), plain);
  // node -> ours
  const nodeCipher = nodeCrypto
    .publicEncrypt(
      { key: publicKey, padding: nodeCrypto.constants.RSA_PKCS1_PADDING },
      Buffer.from(plain, 'utf8'),
    )
    .toString('base64');
  assert.equal(decryptWithPrivateKey(privateKey, nodeCipher), plain);
  // wrong key fails cleanly
  const other = generateKeyPair(1024);
  assert.equal(decryptWithPrivateKey(other.privateKey, ourCipher), null);
});

test('publicKeyFromPrivate and publicKeyBits', () => {
  const { publicKey, privateKey } = generateKeyPair(1024);
  const derived = publicKeyFromPrivate(privateKey);
  assert.ok(derived?.includes('BEGIN PUBLIC KEY'));
  assert.equal(publicKeyBits(publicKey), 1024);
  assert.equal(publicKeyBits(derived!), 1024);
});

test('normalizePem wraps bare base64 and rejects garbage', () => {
  const { publicKey } = generateKeyPair(1024);
  const bare = publicKey.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const wrapped = normalizePem(bare, 'PUBLIC');
  assert.ok(wrapped?.startsWith('-----BEGIN PUBLIC KEY-----\n'));
  assert.ok(wrapped?.endsWith('\n-----END PUBLIC KEY-----'));
  assert.equal(normalizePem('not a key !!!', 'PUBLIC'), null);
  assert.equal(normalizePem('', 'PUBLIC'), null);
});

test('findCipherCandidates and findPublicKeyBlocks detect post content', () => {
  const { publicKey } = generateKeyPair(1024);
  const cipher = encryptWithPublicKey(publicKey, 'hello');
  assert.ok(cipher.length >= 120);
  const text = `看这里 ${cipher} 还有公钥：\n${publicKey}\n结束`;
  assert.deepEqual(findCipherCandidates(text), [cipher]);
  assert.deepEqual(findPublicKeyBlocks(text), [publicKey.trim()]);
  assert.deepEqual(findCipherCandidates('短字符串 abc'), []);
});

test('key records serialize and parse defensively', () => {
  const rec = createKeyRecord({ label: '我的密钥', publicKey: 'pub', privateKey: 'priv' });
  const parsed = parseKeyRecords(serializeKeyRecords([rec]));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].label, '我的密钥');
  assert.deepEqual(parseKeyRecords('broken json'), []);
  assert.deepEqual(parseKeyRecords(JSON.stringify([{ id: 1 }])), []);
});
