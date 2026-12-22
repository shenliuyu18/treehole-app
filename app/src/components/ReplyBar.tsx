import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Identity, Post } from '../grpc/types';
import { useTheme } from '../store/prefs';
import { Avatar } from './Avatar';
import { Button } from './Button';

interface ReplyBarProps {
  identities: Identity[];
  identityCode: string;
  onIdentityChange: (code: string) => void;
  replyTo: Post | null;
  onCancelReply: () => void;
  value: string;
  onChangeText: (text: string) => void;
  sending: boolean;
  onSend: () => void;
}

export function ReplyBar({
  identities,
  identityCode,
  onIdentityChange,
  replyTo,
  onCancelReply,
  value,
  onChangeText,
  sending,
  onSend,
}: ReplyBarProps) {
  const { colors } = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <View style={[styles.wrap, { borderTopColor: colors.separator, backgroundColor: colors.card }]}>
      {replyTo ? (
        <View style={styles.replyRow}>
          <Text style={[styles.replyText, { color: colors.textSecondary }]} numberOfLines={1}>
            回复 #{replyTo.floor ?? '?'} 楼 @{replyTo.identityCode || '匿名'}
          </Text>
          <Pressable onPress={onCancelReply} hitSlop={8}>
            <Text style={[styles.cancel, { color: colors.primary }]}>取消</Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable onPress={() => setPickerOpen(true)} style={styles.identityRow} hitSlop={6}>
        <Ionicons name="person-circle-outline" size={14} color={colors.textMuted} />
        <Text style={[styles.identityText, { color: colors.textSecondary }]}>
          以「{identityCode || '匿名'}」身份回帖
        </Text>
        <Ionicons name="chevron-forward" size={12} color={colors.textMuted} />
      </Pressable>

      <View style={styles.inputRow}>
        <TextInput
          style={[
            styles.input,
            { backgroundColor: colors.inputBg, borderColor: colors.cardBorder, color: colors.text },
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={replyTo ? '回复…' : '写回帖…'}
          placeholderTextColor={colors.textMuted}
          multiline
        />
        <Button title="发送" variant="gradient" size="sm" onPress={onSend} loading={sending} disabled={!value.trim()} style={styles.sendBtn} />
      </View>

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPickerOpen(false)} />
          <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>选择身份</Text>
            {identities.length === 0 ? (
              <Text style={[styles.sheetEmpty, { color: colors.textMuted }]}>暂无可用身份</Text>
            ) : (
              identities.map((identity) => {
                const code = identity.code ?? '';
                const selected = code === identityCode;
                return (
                  <Pressable
                    key={identity.model?.id ?? code}
                    onPress={() => {
                      onIdentityChange(code);
                      setPickerOpen(false);
                    }}
                    style={[styles.sheetRow, { borderBottomColor: colors.separator }]}
                  >
                    <Avatar code={code} size={32} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sheetName, { color: colors.text }]}>{code}</Text>
                      {identity.remark ? <Text style={[styles.sheetRemark, { color: colors.textMuted }]}>{identity.remark}</Text> : null}
                    </View>
                    {selected ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 },
  replyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  replyText: { fontSize: 12, flex: 1, marginRight: 8 },
  cancel: { fontSize: 12, fontWeight: '600' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  identityText: { fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
    maxHeight: 120,
    minHeight: 40,
  },
  sendBtn: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  sheet: { width: '100%', maxWidth: 360, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 8, paddingHorizontal: 4 },
  sheetTitle: { fontSize: 15, fontWeight: '700', paddingHorizontal: 12, paddingVertical: 10 },
  sheetEmpty: { fontSize: 13, paddingHorizontal: 12, paddingVertical: 12 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetName: { fontSize: 15, fontWeight: '600' },
  sheetRemark: { fontSize: 12, marginTop: 2 },
});
