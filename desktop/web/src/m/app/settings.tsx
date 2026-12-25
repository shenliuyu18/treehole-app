import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { api, authOpts, errorMessage } from '../src/api/client';
import { Button } from '../src/components/Button';
import { Screen } from '../src/components/Screen';
import { Segmented } from '../src/components/Segmented';
import { Loading } from '../src/components/StateViews';
import { useToast } from '../src/components/Toast';
import { checkForUpdateNow, currentAppVersion, UpdateDialog } from '../src/components/UpdatePrompt';
import {
  compareVersions,
  parseUpdateStatus,
  UPDATE_STATUS_KEY,
  type LatestRelease,
  type UpdateCheckStatus,
} from '../src/utils/update';
import type { Setting, User } from '../src/grpc/types';
import { useAllTags, useCategories, useGuest, useProfile, useToken } from '../src/hooks/queries';
import { isValidWordsRaw, parseIdList, parseWords, serializeIdList, serializeWords } from '../src/rules/prefs';
import { usePrefs, useTheme, type ThemePreference } from '../src/store/prefs';
import { radius } from '../src/theme/tokens';

function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: disabled ? colors.textFaint : colors.text }]}>{label}</Text>
        {description ? <Text style={[styles.rowHint, { color: colors.textFaint }]}>{description}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor="#ffffff"
      />
    </View>
  );
}

function formatCheckTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Version + last update-check status + manual check (also for guests). */
function AboutSection() {
  const { colors } = useTheme();
  const toast = useToast();
  const [status, setStatus] = useState<UpdateCheckStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<LatestRelease | null>(null);
  const current = currentAppVersion();

  const loadStatus = useCallback(async () => {
    const raw = await AsyncStorage.getItem(UPDATE_STATUS_KEY).catch(() => null);
    setStatus(parseUpdateStatus(raw));
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const checkNow = async () => {
    setChecking(true);
    try {
      const result = await checkForUpdateNow();
      await loadStatus();
      if (!result.release) {
        toast.show(`检测失败：${result.error ?? '网络不可达'}`, 'error');
      } else if (current && compareVersions(result.release.version, current) > 0) {
        setFound(result.release);
      } else {
        toast.show(`已是最新版本 v${result.release.version}`, 'success');
      }
    } finally {
      setChecking(false);
    }
  };

  const statusText = !status
    ? '尚未检测'
    : status.ok
      ? `上次检测 ${formatCheckTime(status.checkedAt)} · 最新 v${status.latestVersion ?? '—'}${status.source === 'cdn' ? '（CDN）' : ''}`
      : `上次检测 ${formatCheckTime(status.checkedAt)} 失败：${status.error ?? '网络不可达'}`;

  return (
    <>
      <Text style={[styles.section, { color: colors.textMuted }]}>关于</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, paddingVertical: 0 }]}>
        <View style={[styles.row, { borderBottomColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>当前版本 v{current ?? '—'}</Text>
            <Text style={[styles.rowHint, { color: colors.textFaint }]}>{statusText}</Text>
          </View>
          <Button title="检查更新" size="sm" variant="soft" loading={checking} onPress={checkNow} />
        </View>
      </View>
      {found ? <UpdateDialog release={found} visible onClose={() => setFound(null)} /> : null}
    </>
  );
}

export default function SettingsScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const token = useToken();
  const guest = useGuest();
  const profile = useProfile();
  const categories = useCategories(!guest);
  const tags = useAllTags(!guest);
  const themePreference = usePrefs((s) => s.preference);
  const setThemePreference = usePrefs((s) => s.setPreference);
  const autoSubscribe = usePrefs((s) => s.autoSubscribe);
  const setAutoSubscribe = usePrefs((s) => s.setAutoSubscribe);

  const [words, setWords] = useState<string[]>([]);
  const [wordsDirty, setWordsDirty] = useState(false);
  const [wordsInvalid, setWordsInvalid] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [inactiveRead, setInactiveRead] = useState(false);
  const [foldThreads, setFoldThreads] = useState(false);
  const [foldPosts, setFoldPosts] = useState(false);
  const [excludeCategoryIds, setExcludeCategoryIds] = useState<string[]>([]);
  const [excludeTagIds, setExcludeTagIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [hydratedFor, setHydratedFor] = useState('');

  useEffect(() => {
    const setting = profile.data?.setting;
    if (!profile.data || hydratedFor === String(profile.dataUpdatedAt)) return;
    setWords(parseWords(setting?.filteredWords));
    setWordsInvalid(!isValidWordsRaw(setting?.filteredWords));
    setWordsDirty(false);
    setInactiveRead(setting?.inactiveRead?.value === true);
    setFoldThreads(setting?.hideBadThreads?.value === true);
    setFoldPosts(setting?.hideBadPosts?.value === true);
    setExcludeCategoryIds(parseIdList(setting?.filteredCategoryIds));
    setExcludeTagIds(parseIdList(setting?.filteredTagIds));
    setHydratedFor(String(profile.dataUpdatedAt));
  }, [profile.data, profile.dataUpdatedAt, hydratedFor]);

  if (guest) {
    // Account-bound preferences (UpdateSetting) are hidden for guests;
    // only the local theme preference remains.
    return (
      <Screen>
        <AboutSection />
        <Text style={[styles.section, { color: colors.textMuted }]}>显示模式</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Segmented
            options={[
              { label: '浅色', value: 'light' },
              { label: '深色', value: 'dark' },
              { label: '跟随系统', value: 'system' },
            ]}
            value={themePreference}
            onChange={(v) => setThemePreference(v as ThemePreference)}
          />
        </View>
        <Text style={[styles.hint, { color: colors.textFaint, marginTop: 16 }]}>
          游客预览模式下仅可调整显示模式，登录后可使用屏蔽词等偏好设置。
        </Text>
      </Screen>
    );
  }

  if (profile.isPending) {
    return (
      <Screen>
        <AboutSection />
        <Loading label="加载中…" />
      </Screen>
    );
  }

  const currentSetting: Setting = profile.data?.setting ?? {};

  const addWord = () => {
    const word = newWord.trim();
    if (!word) return;
    if (words.includes(word)) {
      toast.show('已有该屏蔽词');
      return;
    }
    setWords([...words, word]);
    setWordsDirty(true);
    setWordsInvalid(false);
    setNewWord('');
  };

  const removeWord = (word: string) => {
    setWords(words.filter((w) => w !== word));
    setWordsDirty(true);
    setWordsInvalid(false);
  };

  const toggleId = (list: string[], id: string, setList: (next: string[]) => void) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const save = async () => {
    setSaving(true);
    try {
      const filteredWords = wordsDirty
        ? serializeWords(words)
        : wordsInvalid
          ? currentSetting.filteredWords ?? ''
          : currentSetting.filteredWords || '[]';
      const payload: Setting = {
        filteredWords,
        filteredCategoryIds: serializeIdList(excludeCategoryIds),
        filteredTagIds: serializeIdList(excludeTagIds),
        inactiveRead: { value: inactiveRead },
        hideBadPosts: { value: foldPosts },
        hideBadThreads: { value: foldThreads },
        enablePushNotifications: currentSetting.enablePushNotifications,
        enableUtilities: currentSetting.enableUtilities,
      };
      const saved = await api.updateSetting(payload, authOpts(token));
      qc.setQueryData(['profile'], (old: User | undefined) => (old ? { ...old, setting: saved } : old));
      qc.invalidateQueries({ queryKey: ['feed'] });
      setWordsDirty(false);
      toast.show('设置已保存');
    } catch (err) {
      toast.show(`保存失败：${errorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      {/* About first: version / check-update must not hide below the long
          word-list and timeline sections (user could not find it). */}
      <AboutSection />

      <Text style={[styles.section, { color: colors.textMuted }]}>显示模式</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Segmented
          options={[
            { label: '浅色', value: 'light' },
            { label: '深色', value: 'dark' },
            { label: '跟随系统', value: 'system' },
          ]}
          value={themePreference}
          onChange={(v) => setThemePreference(v as ThemePreference)}
        />
      </View>

      <Text style={[styles.section, { color: colors.textMuted }]}>显示偏好</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, paddingVertical: 0 }]}>
        <SwitchRow label="置灰已读主题帖" value={inactiveRead} onValueChange={setInactiveRead} />
        <SwitchRow label="折叠点踩过多的主题帖" description="净点踩达到 10 时折叠" value={foldThreads} onValueChange={setFoldThreads} />
        <SwitchRow label="折叠点踩过多的楼层" description="净点踩达到 10 时折叠" value={foldPosts} onValueChange={setFoldPosts} />
      </View>

      <Text style={[styles.section, { color: colors.textMuted }]}>通知</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, paddingVertical: 0 }]}>
        <SwitchRow
          label="发帖/回帖自动订阅"
          description="发主题自动订阅新跟帖，回帖自动订阅被回复提醒；关闭后需在帖子页手动订阅"
          value={autoSubscribe}
          onValueChange={setAutoSubscribe}
        />
      </View>

      <Text style={[styles.section, { color: colors.textMuted }]}>屏蔽词</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {wordsInvalid ? (
          <Text style={[styles.warn, { color: colors.warning }]}>无法解析当前屏蔽词，保存其他设置时会保留原内容。</Text>
        ) : null}
        <View style={styles.wordsWrap}>
          {words.length === 0 ? (
            <Text style={[styles.hint, { color: colors.textFaint }]}>暂未设置屏蔽词。命中屏蔽词的主题或楼层会被折叠。</Text>
          ) : (
            words.map((word) => (
              <View key={word} style={[styles.wordChip, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.wordText, { color: colors.text }]}>{word}</Text>
                <Pressable onPress={() => removeWord(word)} hitSlop={6}>
                  <Ionicons name="close" size={14} color={colors.textMuted} />
                </Pressable>
              </View>
            ))
          )}
        </View>
        <View style={styles.wordInputRow}>
          <TextInput
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text }]}
            value={newWord}
            onChangeText={setNewWord}
            placeholder="输入屏蔽词"
            placeholderTextColor={colors.textFaint}
            onSubmitEditing={addWord}
            returnKeyType="done"
          />
          <Button title="添加" size="sm" variant="soft" onPress={addWord} />
        </View>
      </View>

      <Text style={[styles.section, { color: colors.textMuted }]}>自定义时间线</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, paddingVertical: 6 }]}>
        <Text style={[styles.subSection, { color: colors.textFaint }]}>板块（取消勾选后不在时间线展示）</Text>
        {(categories.data ?? []).map((cat) => {
          const id = cat.model?.id ?? '';
          const hideInTimeline = cat.hideInTimeline?.value === true;
          const included = !excludeCategoryIds.includes(id);
          return (
            <Pressable
              key={id}
              disabled={hideInTimeline}
              onPress={() => toggleId(excludeCategoryIds, id, setExcludeCategoryIds)}
              style={[styles.checkRow, { borderBottomColor: colors.border }]}
            >
              <Ionicons
                name={!hideInTimeline && included ? 'checkbox' : 'square-outline'}
                size={20}
                color={!hideInTimeline && included ? colors.primary : colors.textFaint}
              />
              <Text style={[styles.checkLabel, { color: hideInTimeline ? colors.textFaint : colors.text }]}>{cat.name}</Text>
              {hideInTimeline ? <Text style={[styles.rowHint, { color: colors.textFaint }]}>站点不在时间线展示</Text> : null}
            </Pressable>
          );
        })}
        <Text style={[styles.subSection, { color: colors.textFaint }]}>标签（取消勾选后不在时间线展示）</Text>
        {(tags.data ?? []).map((tag) => {
          const id = tag.model?.id ?? '';
          const included = !excludeTagIds.includes(id);
          return (
            <Pressable
              key={id}
              onPress={() => toggleId(excludeTagIds, id, setExcludeTagIds)}
              style={[styles.checkRow, { borderBottomColor: colors.border }]}
            >
              <Ionicons name={included ? 'checkbox' : 'square-outline'} size={20} color={included ? colors.primary : colors.textFaint} />
              <Text style={[styles.checkLabel, { color: colors.text }]}>#{tag.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <Button title="保存设置" onPress={save} loading={saving} style={{ marginTop: 16 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  subSection: { fontSize: 12, fontWeight: '600', marginTop: 8, marginBottom: 4 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1 },
  rowLabel: { fontSize: 15, fontWeight: '600' },
  rowHint: { fontSize: 12, marginTop: 2 },
  warn: { fontSize: 12.5, marginBottom: 8 },
  hint: { fontSize: 12.5 },
  wordsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wordChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  wordText: { fontSize: 13 },
  wordInputRow: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1 },
  checkLabel: { flex: 1, fontSize: 14.5, fontWeight: '600' },
});
