import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, authOpts, errorMessage, isAlreadyCheckedInError } from '../../src/api/client';
import { Avatar } from '../../src/components/Avatar';
import { Card } from '../../src/components/Card';
import { ConfirmDialog } from '../../src/components/Dialog';
import { ErrorState, Loading } from '../../src/components/StateViews';
import { useToast } from '../../src/components/Toast';
import type { User } from '../../src/grpc/types';
import { useProfile, useToken } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';
import { useSession } from '../../src/store/session';
import { formatCount, formatFish } from '../../src/utils/format';

const ROLE_LABELS: Record<number, string> = { 0: '普通用户', 1: '管理员', 2: '超级管理员' };
const STATUS_LABELS: Record<number, string> = { 0: '正常', 1: '只读', 2: '已封禁' };

function localDateKey(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function StatCell({ value, label }: { value?: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.statCell}>
      <Text style={[styles.statValue, { color: colors.text }]}>{formatCount(value)}</Text>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function Entry({
  icon,
  label,
  right,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  right?: React.ReactNode;
  onPress: () => void;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.entry,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.textSecondary} />
      <Text style={[styles.entryLabel, { color: colors.text }]}>{label}</Text>
      {right}
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const token = useToken();
  const signOut = useSession((s) => s.signOut);
  const profile = useProfile();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkedToday, setCheckedToday] = useState(false);

  // Balance can change elsewhere (check-in, appreciating posts, other
  // devices); refresh profile + stats whenever this tab regains focus.
  useFocusEffect(
    useCallback(() => {
      if (token) {
        qc.invalidateQueries({ queryKey: ['profile'] });
        qc.invalidateQueries({ queryKey: ['stats'] });
      }
    }, [token, qc]),
  );

  const stats = useQuery({
    queryKey: ['stats'],
    queryFn: async () => api.getUserStats(authOpts(token)),
    enabled: !!token,
  });

  const account = profile.data?.account ?? '';
  useEffect(() => {
    if (!account) return;
    AsyncStorage.getItem(`treehole.check-in.${account}`)
      .then((v) => setCheckedToday(v === localDateKey()))
      .catch(() => {});
  }, [account]);

  const markCheckedIn = async () => {
    await AsyncStorage.setItem(`treehole.check-in.${account}`, localDateKey()).catch(() => {});
    setCheckedToday(true);
  };

  const checkIn = async () => {
    if (checkingIn || checkedToday) return;
    setCheckingIn(true);
    try {
      const res = await api.checkIn(authOpts(token));
      await markCheckedIn();
      qc.setQueryData(['profile'], (old: User | undefined) =>
        old && res.fishCount !== undefined
          ? { ...old, fish: { ...(old.fish ?? {}), fishCount: res.fishCount } }
          : old,
      );
      toast.show(`签到成功，当前小鱼干 ${formatFish(res.fishCount)}`, 'success');
      qc.invalidateQueries({ queryKey: ['profile'] });
    } catch (err) {
      if (isAlreadyCheckedInError(err)) {
        await markCheckedIn();
        qc.invalidateQueries({ queryKey: ['profile'] });
        toast.show('今天已经签过到了', 'info');
      } else {
        toast.show(`签到失败：${errorMessage(err)}`, 'error');
      }
    } finally {
      setCheckingIn(false);
    }
  };

  const doLogout = async () => {
    setLogoutOpen(false);
    await signOut();
    qc.clear();
    router.replace('/login');
  };

  if (profile.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Loading label="加载中…" />
      </View>
    );
  }
  if (profile.isError || !profile.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ErrorState message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />
      </View>
    );
  }

  const user = profile.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <View style={styles.header}>
            <Avatar code={user.account || '?'} size={56} />
            <Text style={[styles.account, { color: colors.text }]}>{user.account || '已登录用户'}</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              {ROLE_LABELS[user.role ?? 0] ?? '普通用户'}
              {user.status ? ` · ${STATUS_LABELS[user.status] ?? ''}` : ''} · 小鱼干 {formatFish(user.fish?.fishCount)}
            </Text>
          </View>
          <View style={[styles.statsRow, { borderTopColor: colors.separator }]}>
            <StatCell value={stats.data?.threadCount} label="主题" />
            <StatCell value={stats.data?.postCount} label="回帖" />
            <StatCell value={stats.data?.gotLikeCount} label="获赞" />
            <StatCell value={stats.data?.gotHateCount} label="获踩" />
          </View>
        </Card>

        <Card style={{ marginTop: 12 }}>
          <Entry
            icon="calendar-outline"
            label="每日签到"
            right={
              <Text style={[styles.checkInText, { color: checkedToday ? colors.textMuted : colors.primary }]}>
                {checkedToday ? '已签到' : checkingIn ? '签到中…' : '领小鱼干'}
              </Text>
            }
            onPress={checkIn}
          />
          <Entry icon="people-outline" label="身份列表" onPress={() => router.push('/identities')} />
          <Entry icon="document-text-outline" label="我发的帖" onPress={() => router.push('/my/threads')} />
          <Entry icon="star-outline" label="我的收藏" onPress={() => router.push('/my/favorites')} />
          <Entry icon="chatbubbles-outline" label="我参与的" onPress={() => router.push('/my/participate')} />
          <Entry icon="reader-outline" label="我的回复" onPress={() => router.push('/my/posts')} />
          <Entry icon="grid-outline" label="版块目录" onPress={() => router.push('/boards')} />
          <Entry icon="options-outline" label="偏好设置" onPress={() => router.push('/settings')} />
          <Entry icon="key-outline" label="RSA 工具" onPress={() => router.push('/rsa')} last />
        </Card>

        <Pressable
          onPress={() => setLogoutOpen(true)}
          style={({ pressed }) => [styles.logout, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.logoutText, { color: colors.danger }]}>退出登录</Text>
        </Pressable>
      </ScrollView>

      <ConfirmDialog
        visible={logoutOpen}
        title="确定要退出当前账号吗？"
        confirmLabel="退出"
        danger
        onConfirm={doLogout}
        onCancel={() => setLogoutOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 40 },
  header: { padding: 18, alignItems: 'center' },
  account: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  sub: { fontSize: 12, marginTop: 4 },
  statsRow: { flexDirection: 'row', paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth },
  statCell: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 12, marginTop: 2 },
  entry: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 },
  entryLabel: { fontSize: 15, flex: 1 },
  checkInText: { fontSize: 13, fontWeight: '600', marginRight: 4 },
  logout: { padding: 14, alignItems: 'center', marginTop: 8 },
  logoutText: { fontSize: 15, fontWeight: '600' },
});
