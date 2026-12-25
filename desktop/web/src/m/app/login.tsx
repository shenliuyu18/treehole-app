import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import iconPng from '../assets/icon.png';
import { api, errorMessage } from '../src/api/client';
import { normalizeEmailAccount, validateEmailCode } from '../src/auth/email';
import {
  JACCOUNT_REDIRECT_URI,
  buildJAccountAuthUrl,
  createOAuthState,
  loginSourceForPlatform,
  parseCallbackParams,
} from '../src/auth/oauth';
import { Button } from '../src/components/Button';
import { KeyboardAvoider } from '../src/components/KeyboardAvoider';
import { useToast } from '../src/components/Toast';
import { useTheme } from '../src/store/prefs';
import { useSession } from '../src/store/session';

export default function LoginScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const signIn = useSession((s) => s.signIn);
  const enterGuest = useSession((s) => s.enterGuest);
  const exitGuest = useSession((s) => s.exitGuest);
  const codeInputRef = useRef<TextInput>(null);

  const [account, setAccount] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [jaccountBusy, setJaccountBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const source = loginSourceForPlatform(Platform.OS);

  const finishLogin = async (token: string) => {
    await signIn(token);
    router.replace('/');
  };

  const sendCode = async () => {
    if (sending) return;
    let normalized: string;
    try {
      normalized = normalizeEmailAccount(account);
    } catch (err) {
      toast.show(errorMessage(err), 'warning');
      return;
    }
    exitGuest();
    setSending(true);
    try {
      await api.requestEmailCode(normalized, source);
      setAccount(normalized);
      setSent(true);
      setResendIn(60);
      toast.show('验证码已发送到邮箱', 'success');
      setTimeout(() => codeInputRef.current?.focus(), 100);
    } catch (err) {
      toast.show(`发送失败：${errorMessage(err)}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const loginWithCode = async () => {
    if (busy) return;
    try {
      normalizeEmailAccount(account);
      validateEmailCode(code);
    } catch (err) {
      toast.show(errorMessage(err), 'warning');
      return;
    }
    exitGuest();
    setBusy(true);
    try {
      const res = await api.loginWithEmail(normalizeEmailAccount(account), validateEmailCode(code), source);
      if (!res.token) {
        toast.show('登录失败：未返回会话令牌', 'error');
        return;
      }
      await finishLogin(res.token);
    } catch (err) {
      toast.show(`登录失败：${errorMessage(err)}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const doJAccountLogin = async () => {
    if (jaccountBusy) return;
    exitGuest();
    setJaccountBusy(true);
    try {
      const cfg = await api.getOAuthConfig({ channel: 0, source });
      const state = createOAuthState();
      const url = buildJAccountAuthUrl(cfg, JACCOUNT_REDIRECT_URI, state);
      const result = await WebBrowser.openAuthSessionAsync(url, JACCOUNT_REDIRECT_URI);
      if (result.type !== 'success' || !result.url) {
        toast.show('已取消登录', 'warning');
        return;
      }
      const { code: callbackCode, state: callbackState } = parseCallbackParams(result.url);
      if (callbackState && callbackState !== state) {
        toast.show('登录状态校验失败，请重试', 'error');
        return;
      }
      if (!callbackCode) {
        toast.show('jAccount 授权失败', 'error');
        return;
      }
      const res = await api.loginWithJAccount(callbackCode, source);
      if (!res.token) {
        toast.show('登录失败：未返回会话令牌', 'error');
        return;
      }
      await finishLogin(res.token);
    } catch (err) {
      toast.show(`jAccount 登录失败：${errorMessage(err)}`, 'error');
    } finally {
      setJaccountBusy(false);
    }
  };

  return (
    <KeyboardAvoider style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Image source={iconPng} style={styles.logo} />
          <Text style={[styles.title, { color: colors.text }]}>亦可赛艇</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>交大树洞</Text>
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>交大邮箱登录</Text>
        <View style={[styles.inputRow, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            value={account}
            onChangeText={setAccount}
            placeholder="电子邮箱"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!sent}
            returnKeyType="send"
            onSubmitEditing={sendCode}
          />
          <Text style={[styles.suffix, { color: colors.textMuted }]}>@sjtu.edu.cn</Text>
        </View>

        {sent ? (
          <>
            <View style={[styles.inputRow, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
              <TextInput
                ref={codeInputRef}
                style={[styles.input, { color: colors.text }]}
                value={code}
                onChangeText={setCode}
                placeholder="邮箱收到的验证码"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={6}
                returnKeyType="go"
                onSubmitEditing={loginWithCode}
              />
            </View>
            <Button title="登录" variant="gradient" size="lg" loading={busy} onPress={loginWithCode} />
            <Text style={[styles.codeHint, { color: colors.textMuted }]}>
              没收到？确认邮箱无误，看看垃圾邮件箱；验证码发到 {account}@sjtu.edu.cn
            </Text>
            <Pressable
              onPress={sendCode}
              disabled={resendIn > 0 || sending}
              style={styles.switchEmail}
              hitSlop={8}
            >
              <Text style={[styles.switchEmailText, { color: resendIn > 0 ? colors.textMuted : colors.primary }]}>
                {sending ? '发送中…' : resendIn > 0 ? `重新发送（${resendIn}s）` : '重新发送验证码'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSent(false);
                setCode('');
              }}
              style={styles.switchEmail}
              hitSlop={8}
            >
              <Text style={[styles.switchEmailText, { color: colors.primary }]}>‹ 换个邮箱</Text>
            </Pressable>
          </>
        ) : (
          <Button title="发送验证码" variant="gradient" size="lg" loading={sending} onPress={sendCode} />
        )}

        <View style={styles.divider}>
          <View style={[styles.dividerLine, { backgroundColor: colors.separator }]} />
          <Text style={[styles.dividerText, { color: colors.textMuted }]}>或</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.separator }]} />
        </View>

        <Pressable
          onPress={doJAccountLogin}
          style={({ pressed }) => [
            styles.jaccountBtn,
            { borderColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="school-outline" size={18} color={colors.text} />
          <Text style={[styles.jaccountText, { color: colors.text }]}>使用 jAccount 登录</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            enterGuest();
            router.replace('/');
          }}
          style={({ pressed }) => [styles.guestBtn, { opacity: pressed ? 0.7 : 1 }]}
          hitSlop={8}
        >
          <Text style={[styles.guestText, { color: colors.textMuted }]}>先看看（游客预览）</Text>
        </Pressable>

        <Text style={[styles.agree, { color: colors.textMuted }]}>登录即表示同意亦可赛艇的社区规范。</Text>
      </ScrollView>
    </KeyboardAvoider>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 24, flexGrow: 1 },
  hero: { alignItems: 'center', marginBottom: 48 },
  logo: { width: 84, height: 84, borderRadius: 18 },
  title: { fontSize: 24, fontWeight: '700', marginTop: 16 },
  subtitle: { fontSize: 13, marginTop: 4 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 10 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: 11 },
  suffix: { fontSize: 14 },
  switchEmail: { alignSelf: 'center', marginTop: 14 },
  codeHint: { fontSize: 12, textAlign: 'center', marginTop: 12, lineHeight: 17 },
  switchEmailText: { fontSize: 13, fontWeight: '600' },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 28, gap: 12 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12 },
  jaccountBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  jaccountText: { fontSize: 15, fontWeight: '600' },
  guestBtn: { alignSelf: 'center', marginTop: 28, paddingVertical: 6, paddingHorizontal: 12 },
  guestText: { fontSize: 14, fontWeight: '600' },
  agree: { fontSize: 11, textAlign: 'center', marginTop: 24, lineHeight: 16 },
});
