import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, authOpts, errorMessage } from '../src/api/client';
import { Avatar } from '../src/components/Avatar';
import { Badge } from '../src/components/Badge';
import { Button } from '../src/components/Button';
import { Card } from '../src/components/Card';
import { ConfirmDialog } from '../src/components/Dialog';
import { Screen } from '../src/components/Screen';
import { EmptyState, ErrorState, Loading } from '../src/components/StateViews';
import { useToast } from '../src/components/Toast';
import type { Identity, User } from '../src/grpc/types';
import { useProfile, useToken } from '../src/hooks/queries';
import { useTheme } from '../src/store/prefs';

type DialogState = { kind: 'claim' } | { kind: 'disable'; identity: Identity } | null;

export default function IdentitiesScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const token = useToken();
  const profile = useProfile();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [busy, setBusy] = useState(false);
  const [switchingId, setSwitchingId] = useState('');

  const quota = useQuery({
    queryKey: ['quota'],
    queryFn: async () => api.getCreateIdentityQuota(authOpts(token)),
    enabled: !!token,
  });

  const setProfile = (user: User) => qc.setQueryData(['profile'], user);

  const switchIdentity = async (identity: Identity) => {
    const id = identity.model?.id;
    if (!id) return;
    setSwitchingId(id);
    try {
      const user = await api.setActiveIdentity(id, authOpts(token));
      setProfile(user);
      toast.show(`已切换到 ${identity.code ?? ''}`);
    } catch (err) {
      toast.show(`切换失败：${errorMessage(err)}`);
    } finally {
      setSwitchingId('');
    }
  };

  const confirmDialog = async () => {
    if (!dialog) return;
    setBusy(true);
    try {
      if (dialog.kind === 'claim') {
        const user = await api.createIdentity(authOpts(token));
        setProfile(user);
        qc.invalidateQueries({ queryKey: ['quota'] });
        toast.show('已领取新身份');
      } else {
        const id = dialog.identity.model?.id;
        if (id) {
          const user = await api.disableIdentity(id, authOpts(token));
          setProfile(user);
          toast.show('已删除身份');
        }
      }
      setDialog(null);
    } catch (err) {
      toast.show(`${dialog.kind === 'claim' ? '领取' : '删除'}失败：${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  };

  if (profile.isPending) {
    return (
      <Screen scroll={false} padded={false}>
        <Loading label="加载中…" />
      </Screen>
    );
  }
  if (profile.isError || !profile.data) {
    return (
      <Screen scroll={false} padded={false}>
        <ErrorState message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />
      </Screen>
    );
  }

  const identities = profile.data.identities ?? [];
  const monthlyRemain = Number(quota.data?.monthlyRemain ?? 0);
  const remain = Number(quota.data?.remain ?? 0);

  return (
    <>
      <Screen>
        {identities.length === 0 ? (
          <EmptyState title="还没有身份，点下方领取一个吧" />
        ) : (
          <Card>
            {identities.map((identity, idx) => {
              const id = identity.model?.id ?? '';
              const isActive = identity.isActive === true;
              const normal = (identity.status ?? 0) === 0;
              return (
                <View
                  key={id}
                  style={[
                    styles.row,
                    idx < identities.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
                  ]}
                >
                  <Avatar code={identity.code} size={40} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={[styles.code, { color: colors.text }]}>{identity.code}</Text>
                      {isActive ? <Badge bg={colors.primary} color="#ffffff">当前活跃</Badge> : null}
                      {!normal ? (
                        <Badge>{(identity.status ?? 0) === 1 ? '已删除' : '已封禁'}</Badge>
                      ) : null}
                    </View>
                    {identity.remark ? (
                      <Text style={[styles.remark, { color: colors.textMuted }]}>{identity.remark}</Text>
                    ) : null}
                  </View>
                  {!isActive && normal ? (
                    <Pressable onPress={() => switchIdentity(identity)} hitSlop={8} disabled={switchingId === id}>
                      <Text style={[styles.actionText, { color: colors.primary, opacity: switchingId === id ? 0.5 : 1 }]}>
                        {switchingId === id ? '切换中…' : '切换'}
                      </Text>
                    </Pressable>
                  ) : null}
                  {normal ? (
                    <Pressable onPress={() => setDialog({ kind: 'disable', identity })} hitSlop={8}>
                      <Text style={[styles.actionText, { color: colors.danger }]}>删除</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </Card>
        )}

        <Card style={{ marginTop: 12 }}>
          <View style={styles.claimBox}>
            <Text style={[styles.claimTitle, { color: colors.text }]}>
              {monthlyRemain > 0 ? `本月还可领取 ${monthlyRemain} 个` : '本月领取次数已用尽'}
            </Text>
            <Text style={[styles.claimHint, { color: colors.textMuted }]}>
              {monthlyRemain > 0 ? `剩余 ${remain} 个身份名额` : '本月领取次数已用尽，下个月再来吧'}
            </Text>
            <Button
              title="领取新身份"
              variant="gradient"
              onPress={() => setDialog({ kind: 'claim' })}
              disabled={monthlyRemain <= 0 || quota.isError}
              style={{ marginTop: 12 }}
            />
          </View>
        </Card>

        <Text style={[styles.note, { color: colors.textMuted }]}>
          默认身份会用于发帖和回帖。删除身份后，此身份的历史发帖将不受影响。
        </Text>
      </Screen>

      <ConfirmDialog
        visible={!!dialog}
        title={
          dialog?.kind === 'claim'
            ? '确认领取一个新身份？'
            : dialog?.kind === 'disable'
              ? `删除身份 ${dialog.identity.code ?? ''}？`
              : ''
        }
        message={
          dialog?.kind === 'claim'
            ? `本月还可领取 ${monthlyRemain} 个`
            : '删除后此身份的历史发帖将不受影响。'
        }
        confirmLabel={dialog?.kind === 'claim' ? '确认领取' : '删除'}
        danger={dialog?.kind === 'disable'}
        loading={busy}
        onConfirm={confirmDialog}
        onCancel={() => (busy ? undefined : setDialog(null))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  code: { fontSize: 15, fontWeight: '600' },
  remark: { fontSize: 12, marginTop: 2 },
  actionText: { fontSize: 13, fontWeight: '600' },
  claimBox: { padding: 16 },
  claimTitle: { fontSize: 14, fontWeight: '600' },
  claimHint: { fontSize: 12, marginTop: 4 },
  note: { fontSize: 12, marginTop: 12, lineHeight: 17 },
});
