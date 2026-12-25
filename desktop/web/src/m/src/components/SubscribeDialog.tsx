import React from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useTheme } from '../store/prefs';
import { Button } from './Button';

interface SubscribeDialogProps {
  visible: boolean;
  mention: boolean;
  post: boolean;
  onChangeMention: (value: boolean) => void;
  onChangePost: (value: boolean) => void;
  onSave: () => void;
  onCancel: () => void;
  saving?: boolean;
}

export function SubscribeDialog({
  visible,
  mention,
  post,
  onChangeMention,
  onChangePost,
  onSave,
  onCancel,
  saving,
}: SubscribeDialogProps) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={saving ? undefined : onCancel} />
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <Text style={[styles.title, { color: colors.text }]}>订阅设置</Text>
          <View style={[styles.row, { borderBottomColor: colors.separator }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.text }]}>我的回帖被回复</Text>
              <Text style={[styles.hint, { color: colors.textMuted }]}>有人在主题里回复我时通知我</Text>
            </View>
            <Switch
              value={mention}
              onValueChange={onChangeMention}
              trackColor={{ true: colors.primary, false: colors.cardBorder }}
              thumbColor="#ffffff"
            />
          </View>
          <View style={[styles.row, { borderBottomColor: colors.separator }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.text }]}>主题有新跟帖</Text>
              <Text style={[styles.hint, { color: colors.textMuted }]}>该主题有新回复时通知我</Text>
            </View>
            <Switch
              value={post}
              onValueChange={onChangePost}
              trackColor={{ true: colors.primary, false: colors.cardBorder }}
              thumbColor="#ffffff"
            />
          </View>
          <View style={styles.actions}>
            <Button title="取消" variant="ghost" size="sm" style={styles.action} onPress={onCancel} disabled={saving} />
            <Button title="保存" variant="gradient" size="sm" style={styles.action} onPress={onSave} loading={saving} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  card: { width: '100%', maxWidth: 340, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 20 },
  title: { fontSize: 17, fontWeight: '700', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  action: { flex: 1 },
});
