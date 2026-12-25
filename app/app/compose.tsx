import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, authOpts, errorMessage } from '../src/api/client';
import { Button } from '../src/components/Button';
import { Chip } from '../src/components/Chip';
import { KeyboardAvoider } from '../src/components/KeyboardAvoider';
import { useToast } from '../src/components/Toast';
import { useAllTags, useCategories, useProfile, useToken } from '../src/hooks/queries';
import { usePrefs, useTheme } from '../src/store/prefs';

const DRAFT_KEY = 'treehole.draft.thread';

interface ThreadDraft {
  title?: string;
  content?: string;
  categoryId?: string;
  tagIds?: string[];
  identityCode?: string;
}

export default function ComposeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const token = useToken();
  const profile = useProfile();
  const categories = useCategories();
  const tags = useAllTags();

  const identities = useMemo(
    () => (profile.data?.identities ?? []).filter((i) => (i.status ?? 0) === 0),
    [profile.data?.identities],
  );
  const activeCode = identities.find((i) => i.isActive)?.code ?? identities[0]?.code ?? '';

  const [identityCode, setIdentityCode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [publishing, setPublishing] = useState(false);
  const restored = useRef(false);

  const chosenIdentity = identityCode || activeCode;

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(DRAFT_KEY);
        if (raw) {
          const draft = JSON.parse(raw) as ThreadDraft;
          if (draft.title) setTitle(draft.title);
          if (draft.content) setContent(draft.content);
          if (draft.categoryId) setCategoryId(draft.categoryId);
          if (Array.isArray(draft.tagIds)) setTagIds(draft.tagIds.map(String));
          if (draft.identityCode) setIdentityCode(draft.identityCode);
        }
      } catch {
        // ignore broken draft
      } finally {
        restored.current = true;
      }
    })();
  }, []);

  useEffect(() => {
    if (!restored.current) return;
    const timer = setTimeout(() => {
      const draft: ThreadDraft = { title, content, categoryId, tagIds, identityCode: chosenIdentity };
      AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft)).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [title, content, categoryId, tagIds, chosenIdentity]);

  const toggleTag = (id: string) => {
    setTagIds((prev) => {
      if (prev.includes(id)) return prev.filter((t) => t !== id);
      if (prev.length >= 3) {
        toast.show('标签最多选择 3 个', 'warning');
        return prev;
      }
      return [...prev, id];
    });
  };

  const publish = async () => {
    if (!categoryId) {
      toast.show('请选择分区', 'warning');
      return;
    }
    if (!content.trim()) {
      toast.show('内容不能为空', 'warning');
      return;
    }
    if (!chosenIdentity) {
      toast.show('暂无可用身份，请先在身份列表领取', 'warning');
      return;
    }
    setPublishing(true);
    try {
      const res = await api.putThread(
        {
          title: title.trim() || undefined,
          categoryId,
          tagIds,
          identityCode: chosenIdentity,
          content: content.trim(),
        },
        authOpts(token),
      );
      await AsyncStorage.removeItem(DRAFT_KEY).catch(() => {});
      toast.show('发布成功');
      const newId = res.model?.id;
      // Upstream reply notifications are subscription-gated; subscribe the
      // new thread to new-post notifications unless the user opted out.
      // Fire-and-forget: a subscribe failure must not fail the publish.
      if (newId && usePrefs.getState().autoSubscribe) {
        api.putSubscribe({ threadId: newId, subscribePost: true }, authOpts(token)).catch(() => {});
      }
      if (newId) router.replace(`/thread/${newId}`);
      else router.replace('/');
    } catch (err) {
      toast.show(`发布失败：${errorMessage(err)}`);
    } finally {
      setPublishing(false);
    }
  };

  const inputStyle = [styles.input, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder, color: colors.text }];

  return (
    <KeyboardAvoider style={{ flex: 1, backgroundColor: colors.bg }} iosOffset={90}>
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.label, { color: colors.text }]}>发帖身份</Text>
      <View style={styles.chips}>
        {identities.length === 0 ? (
          <Pressable onPress={() => router.push('/identities')}>
            <Text style={[styles.link, { color: colors.primary }]}>暂无可用身份，去领取 ›</Text>
          </Pressable>
        ) : (
          identities.map((identity) => (
            <Chip
              key={identity.model?.id ?? identity.code}
              label={identity.code ?? ''}
              selected={(identity.code ?? '') === chosenIdentity}
              onPress={() => setIdentityCode(identity.code ?? '')}
            />
          ))
        )}
      </View>

      <Text style={[styles.label, { color: colors.text }]}>分区</Text>
      <View style={styles.chips}>
        {(categories.data ?? []).length === 0 ? (
          <Text style={[styles.hint, { color: colors.textMuted }]}>暂无可用分区</Text>
        ) : (
          (categories.data ?? []).map((cat) => (
            <Chip
              key={cat.model?.id}
              label={cat.name ?? ''}
              selected={categoryId === (cat.model?.id ?? '')}
              onPress={() => setCategoryId(cat.model?.id ?? '')}
            />
          ))
        )}
      </View>

      <Text style={[styles.label, { color: colors.text }]}>标签（最多 3 个）</Text>
      <View style={styles.chips}>
        {(tags.data ?? []).map((tag) => (
          <Chip
            key={tag.model?.id}
            label={`#${tag.name ?? ''}`}
            selected={tagIds.includes(tag.model?.id ?? '')}
            onPress={() => toggleTag(tag.model?.id ?? '')}
          />
        ))}
      </View>

      <Text style={[styles.label, { color: colors.text }]}>标题</Text>
      <TextInput
        style={[inputStyle, styles.single]}
        value={title}
        onChangeText={setTitle}
        placeholder="给帖子起个标题"
        placeholderTextColor={colors.textMuted}
        maxLength={80}
      />

      <Text style={[styles.fieldLabel, { color: colors.text }]}>正文</Text>
      <TextInput
        style={[inputStyle, styles.textarea]}
        value={content}
        onChangeText={setContent}
        placeholder="说点什么吧…（支持 Markdown）"
        placeholderTextColor={colors.textMuted}
        multiline
        textAlignVertical="top"
      />

      <Button title="发布" variant="gradient" size="lg" onPress={publish} loading={publishing} style={{ marginTop: 20 }} />
    </ScrollView>
    </KeyboardAvoider>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  fieldLabel: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  hint: { fontSize: 13 },
  link: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  single: { paddingVertical: 11, marginBottom: 14 },
  textarea: { minHeight: 160, paddingVertical: 10, lineHeight: 22 },
});
