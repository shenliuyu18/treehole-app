import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../src/components/Button';
import { ConfirmDialog } from '../src/components/Dialog';
import { Screen } from '../src/components/Screen';
import { Segmented } from '../src/components/Segmented';
import { useToast } from '../src/components/Toast';
import {
  decryptWithPrivateKey,
  encryptWithPublicKey,
  generateKeyPair,
  normalizePem,
  publicKeyBits,
  publicKeyFromPrivate,
} from '../src/rsa/crypto';
import { createKeyRecord, type RsaKeyRecord } from '../src/rsa/keys';
import { useTheme } from '../src/store/prefs';
import { useRsaKeys } from '../src/store/rsa';
import { radius } from '../src/theme/tokens';
import { formatDateTime } from '../src/utils/format';

type Tab = 'keys' | 'encrypt' | 'decrypt';

export default function RsaScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams<{ cipher?: string; publicKey?: string }>();
  const { keys, addKey, removeKey } = useRsaKeys();

  const [tab, setTab] = useState<Tab>(params.cipher ? 'decrypt' : params.publicKey ? 'encrypt' : 'keys');

  // key management
  const [genLabel, setGenLabel] = useState('');
  const [genBits, setGenBits] = useState<number>(2048);
  const [generating, setGenerating] = useState(false);
  const [importLabel, setImportLabel] = useState('');
  const [importPublic, setImportPublic] = useState('');
  const [importPrivate, setImportPrivate] = useState('');
  const [deletingKey, setDeletingKey] = useState<RsaKeyRecord | null>(null);

  // encrypt
  const [encPublicKey, setEncPublicKey] = useState(params.publicKey ? String(params.publicKey) : '');
  const [encPlain, setEncPlain] = useState('');
  const [encCipher, setEncCipher] = useState('');

  // decrypt
  const [decCipher, setDecCipher] = useState(params.cipher ? String(params.cipher) : '');
  const [decKeyId, setDecKeyId] = useState('');
  const [tempPrivate, setTempPrivate] = useState('');
  const [decPlain, setDecPlain] = useState('');

  const privateKeys = useMemo(() => keys.filter((k) => !!k.privateKey), [keys]);

  useEffect(() => {
    if (!decKeyId && privateKeys.length > 0) setDecKeyId(privateKeys[0].id);
  }, [privateKeys, decKeyId]);

  const generate = () => {
    if (generating) return;
    setGenerating(true);
    setTimeout(() => {
      try {
        const pair = generateKeyPair(genBits);
        const record = createKeyRecord({ label: genLabel || `密钥 ${keys.length + 1}`, ...pair });
        addKey(record);
        setGenLabel('');
        toast.show('已生成新的密钥对。');
      } catch (err) {
        toast.show(err instanceof Error ? err.message : '生成失败');
      } finally {
        setGenerating(false);
      }
    }, 30);
  };

  const importKey = () => {
    const pubInput = importPublic.trim();
    const privInput = importPrivate.trim();
    if (!pubInput && !privInput) {
      toast.show('请粘贴可用的 RSA 公钥或私钥。');
      return;
    }
    let privateKey = '';
    let publicKey = '';
    if (privInput) {
      const normalized = normalizePem(privInput, 'PRIVATE');
      if (!normalized) {
        toast.show('导入失败。');
        return;
      }
      privateKey = normalized;
      publicKey = pubInput ? normalizePem(pubInput, 'PUBLIC') ?? '' : publicKeyFromPrivate(normalized) ?? '';
      if (!publicKey) {
        toast.show('导入失败。');
        return;
      }
    } else {
      const normalized = normalizePem(pubInput, 'PUBLIC');
      if (!normalized) {
        toast.show('未识别到有效的 RSA 公钥。');
        return;
      }
      publicKey = normalized;
    }
    addKey(createKeyRecord({ label: importLabel || `密钥 ${keys.length + 1}`, publicKey, privateKey }));
    setImportLabel('');
    setImportPublic('');
    setImportPrivate('');
    toast.show('密钥已导入。');
  };

  const copyPublic = async (key: RsaKeyRecord) => {
    await Clipboard.setStringAsync(key.publicKey);
    toast.show('已复制公钥');
  };

  const plainBytes = useMemo(() => {
    const text = encPlain;
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.codePointAt(i) ?? 0;
      bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
      if (code > 0xffff) i += 1;
    }
    return bytes;
  }, [encPlain]);

  const bits = useMemo(() => publicKeyBits(encPublicKey), [encPublicKey]);
  const maxBytes = bits ? bits / 8 - 11 : null;
  const tooLong = maxBytes !== null && plainBytes > maxBytes;

  const doEncrypt = async () => {
    if (!encPlain) {
      toast.show('请输入要加密的明文。');
      return;
    }
    if (tooLong) {
      toast.show(`明文超出上限，请缩短内容。`);
      return;
    }
    try {
      const cipher = encryptWithPublicKey(encPublicKey, encPlain);
      setEncCipher(cipher);
      await Clipboard.setStringAsync(cipher);
      toast.show('已加密并复制密文。');
    } catch (err) {
      toast.show(err instanceof Error ? err.message : '加密失败，请检查公钥格式。');
    }
  };

  const pasteCipher = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (text) setDecCipher(text.trim());
    } catch {
      toast.show('复制失败，请检查剪贴板权限。');
    }
  };

  const doDecrypt = () => {
    const key = privateKeys.find((k) => k.id === decKeyId);
    const privatePem = tempPrivate.trim() ? normalizePem(tempPrivate, 'PRIVATE') ?? '' : key?.privateKey ?? '';
    if (!privatePem) {
      toast.show('请选择本地私钥或粘贴临时私钥。');
      return;
    }
    const cipher = decCipher.replace(/\s+/g, '');
    if (!cipher) {
      toast.show('请粘贴 Base64 密文。');
      return;
    }
    const plain = decryptWithPrivateKey(privatePem, cipher);
    if (plain === null) {
      setDecPlain('');
      toast.show('解密失败，请检查私钥和密文是否匹配。');
      return;
    }
    setDecPlain(plain);
    toast.show('解密成功');
  };

  const inputStyle = [styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }];

  return (
    <>
      <Screen>
        <Segmented
          options={[
            { label: '密钥', value: 'keys' },
            { label: '加密', value: 'encrypt' },
            { label: '解密', value: 'decrypt' },
          ]}
          value={tab}
          onChange={(v) => setTab(v as Tab)}
        />

        {tab === 'keys' ? (
          <View style={{ marginTop: 14 }}>
            <Text style={[styles.section, { color: colors.textMuted }]}>本地密钥</Text>
            {keys.length === 0 ? (
              <View style={[styles.emptyBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.hint, { color: colors.textFaint }]}>暂无本地密钥。可在下方生成一对新密钥，或导入已有的公钥或私钥。</Text>
              </View>
            ) : (
              keys.map((key) => (
                <View key={key.id} style={[styles.keyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.keyLabel, { color: colors.text }]}>{key.label}</Text>
                    <Text style={[styles.keyMeta, { color: colors.textFaint }]}>
                      {publicKeyBits(key.publicKey) ?? '?'} 位 · {key.privateKey ? '含私钥' : '仅公钥'} · {formatDateTime(new Date(key.createdAt).getTime())}
                    </Text>
                  </View>
                  <View style={styles.keyActions}>
                    <Button title="复制公钥" size="sm" variant="soft" onPress={() => copyPublic(key)} />
                    <Button title="删除" size="sm" variant="ghost" onPress={() => setDeletingKey(key)} />
                  </View>
                </View>
              ))
            )}
            <Text style={[styles.note, { color: colors.textFaint }]}>密钥仅保存在当前设备。清除应用数据前，请备份私钥。</Text>

            <Text style={[styles.section, { color: colors.textMuted }]}>生成密钥</Text>
            <View style={[styles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>密钥备注</Text>
              <TextInput
                style={inputStyle}
                value={genLabel}
                onChangeText={setGenLabel}
                placeholder="例如：常用密钥"
                placeholderTextColor={colors.textFaint}
              />
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>密钥位数</Text>
              <Segmented
                options={[
                  { label: '1024 位', value: 1024 },
                  { label: '2048 位', value: 2048 },
                ]}
                value={genBits}
                onChange={(v) => setGenBits(Number(v))}
              />
              <Button title={generating ? '生成中…' : '生成密钥'} onPress={generate} loading={generating} style={{ marginTop: 12 }} />
            </View>

            <Text style={[styles.section, { color: colors.textMuted }]}>导入密钥</Text>
            <View style={[styles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>密钥备注</Text>
              <TextInput
                style={inputStyle}
                value={importLabel}
                onChangeText={setImportLabel}
                placeholder="可选"
                placeholderTextColor={colors.textFaint}
              />
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>公钥</Text>
              <TextInput
                style={[inputStyle, styles.multi]}
                value={importPublic}
                onChangeText={setImportPublic}
                placeholder="粘贴 PEM 或 Base64 公钥"
                placeholderTextColor={colors.textFaint}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>私钥</Text>
              <TextInput
                style={[inputStyle, styles.multi]}
                value={importPrivate}
                onChangeText={setImportPrivate}
                placeholder="粘贴私钥（可选；只填私钥时会自动生成对应公钥）"
                placeholderTextColor={colors.textFaint}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Button title="导入密钥" variant="soft" onPress={importKey} style={{ marginTop: 12 }} />
            </View>
          </View>
        ) : null}

        {tab === 'encrypt' ? (
          <View style={{ marginTop: 14 }}>
            <Text style={[styles.section, { color: colors.textMuted }]}>公钥</Text>
            <View style={[styles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {keys.filter((k) => k.publicKey).length > 0 ? (
                <View style={styles.keyChips}>
                  {keys
                    .filter((k) => k.publicKey)
                    .map((k) => (
                      <Pressable
                        key={k.id}
                        onPress={() => setEncPublicKey(k.publicKey)}
                        style={[styles.keyChip, { backgroundColor: colors.primarySoft }]}
                      >
                        <Text style={[styles.keyChipText, { color: colors.primary }]}>{k.label}</Text>
                      </Pressable>
                    ))}
                </View>
              ) : null}
              <TextInput
                style={[inputStyle, styles.multi]}
                value={encPublicKey}
                onChangeText={setEncPublicKey}
                placeholder="粘贴 PEM 或 Base64 公钥"
                placeholderTextColor={colors.textFaint}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
              />
              {encPublicKey.trim() ? (
                <Text style={[styles.keyMeta, { color: colors.textFaint }]}>
                  {bits ? `已识别 ${bits} 位 RSA 公钥` : '未识别到有效的 RSA 公钥。'}
                </Text>
              ) : null}
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>明文</Text>
              <TextInput
                style={[inputStyle, styles.multi]}
                value={encPlain}
                onChangeText={setEncPlain}
                placeholder="输入要加密的文字"
                placeholderTextColor={colors.textFaint}
                multiline
              />
              <Text style={[styles.keyMeta, { color: tooLong ? colors.danger : colors.textFaint }]}>
                明文 {plainBytes} 字节{maxBytes !== null ? `，${bits} 位密钥上限 ${maxBytes} 字节` : ''}
                {tooLong ? '（明文超出上限，请缩短内容。）' : ''}
              </Text>
              <Button title="加密并复制" onPress={doEncrypt} disabled={tooLong} style={{ marginTop: 10 }} />
              {encCipher ? (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>密文</Text>
                  <TextInput style={[inputStyle, styles.multi]} value={encCipher} editable={false} multiline />
                  <Button
                    title="再次复制密文"
                    size="sm"
                    variant="soft"
                    onPress={async () => {
                      await Clipboard.setStringAsync(encCipher);
                      toast.show('已复制密文');
                    }}
                    style={{ marginTop: 8 }}
                  />
                </>
              ) : null}
              <Text style={[styles.note, { color: colors.textFaint }]}>
                使用此公钥加密，结果与 bejson 的 RSA 工具（PKCS#1 v1.5）互通。
              </Text>
            </View>
          </View>
        ) : null}

        {tab === 'decrypt' ? (
          <View style={{ marginTop: 14 }}>
            <Text style={[styles.section, { color: colors.textMuted }]}>密文</Text>
            <View style={[styles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <TextInput
                style={[inputStyle, styles.multi]}
                value={decCipher}
                onChangeText={setDecCipher}
                placeholder="粘贴 Base64 密文"
                placeholderTextColor={colors.textFaint}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Button title="从剪贴板粘贴" size="sm" variant="ghost" onPress={pasteCipher} style={{ marginTop: 8 }} />

              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>选择本地密钥</Text>
              {privateKeys.length === 0 ? (
                <Text style={[styles.hint, { color: colors.textFaint }]}>
                  本地还没有私钥。可在「密钥」页生成或导入，或在下方粘贴临时私钥解密。
                </Text>
              ) : (
                <View style={styles.keyChips}>
                  {privateKeys.map((k) => {
                    const active = k.id === decKeyId;
                    return (
                      <Pressable
                        key={k.id}
                        onPress={() => setDecKeyId(k.id)}
                        style={[styles.keyChip, { backgroundColor: active ? colors.primary : colors.cardAlt }]}
                      >
                        <Text style={[styles.keyChipText, { color: active ? colors.onPrimary : colors.text }]}>{k.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>临时私钥</Text>
              <TextInput
                style={[inputStyle, styles.multi]}
                value={tempPrivate}
                onChangeText={setTempPrivate}
                placeholder="粘贴私钥，仅用于本次解密"
                placeholderTextColor={colors.textFaint}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Button title="解密" onPress={doDecrypt} style={{ marginTop: 10 }} />
              {decPlain ? (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>解密结果</Text>
                  <TextInput style={[inputStyle, styles.multi]} value={decPlain} editable={false} multiline />
                  <Button
                    title="复制明文"
                    size="sm"
                    variant="soft"
                    onPress={async () => {
                      await Clipboard.setStringAsync(decPlain);
                      toast.show('已复制明文');
                    }}
                    style={{ marginTop: 8 }}
                  />
                </>
              ) : null}
              <Text style={[styles.note, { color: colors.textFaint }]}>
                若本地私钥解不开，可粘贴对应的临时私钥再试。解密失败时请检查私钥和密文是否匹配。
              </Text>
            </View>
          </View>
        ) : null}
      </Screen>

      <ConfirmDialog
        visible={!!deletingKey}
        title={`删除密钥「${deletingKey?.label ?? ''}」？`}
        message="密钥将从当前设备移除，且无法恢复。"
        confirmLabel="删除"
        danger
        onConfirm={() => {
          if (deletingKey) removeKey(deletingKey.id);
          setDeletingKey(null);
          toast.show('密钥已删除。');
        }}
        onCancel={() => setDeletingKey(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  fieldLabel: { fontSize: 12.5, fontWeight: '600', marginTop: 10, marginBottom: 6 },
  box: { borderWidth: 1, borderRadius: radius.lg, padding: 14 },
  emptyBox: { borderWidth: 1, borderRadius: radius.lg, padding: 16 },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  multi: { minHeight: 72, textAlignVertical: 'top' },
  hint: { fontSize: 12.5, lineHeight: 18 },
  note: { fontSize: 12, lineHeight: 18, marginTop: 10 },
  keyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 12,
    marginBottom: 8,
  },
  keyLabel: { fontSize: 15, fontWeight: '700' },
  keyMeta: { fontSize: 12, marginTop: 3 },
  keyActions: { gap: 6 },
  keyChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  keyChip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  keyChipText: { fontSize: 12.5, fontWeight: '600' },
});
