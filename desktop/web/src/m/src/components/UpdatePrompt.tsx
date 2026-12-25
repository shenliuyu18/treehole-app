import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../store/prefs';
import { useSession } from '../store/session';
import {
  decideUpdate,
  fetchLatestRelease,
  formatReleaseDate,
  isCacheFresh,
  normalizeVersion,
  parseChangelog,
  parseUpdateCache,
  UPDATE_CACHE_KEY,
  UPDATE_IGNORED_KEY,
  UPDATE_STATUS_KEY,
  type LatestRelease,
  type UpdateCheckStatus,
} from '../utils/update';
import { Button } from './Button';

/** Installed version: native build version first, embedded config as backup. */
export function currentAppVersion(): string | null {
  return normalizeVersion(Application.nativeApplicationVersion) ?? normalizeVersion(Constants.expoConfig?.version);
}

export async function recordUpdateStatus(status: UpdateCheckStatus): Promise<void> {
  await AsyncStorage.setItem(UPDATE_STATUS_KEY, JSON.stringify(status)).catch(() => undefined);
}

/**
 * Force a fresh update check (bypasses the 6h cache), update cache+status,
 * and return the raw result. Used by the settings page manual check.
 */
export async function checkForUpdateNow() {
  const result = await fetchLatestRelease();
  const now = Date.now();
  await recordUpdateStatus({
    checkedAt: now,
    ok: !!result.release,
    source: result.source,
    latestVersion: result.release?.version ?? null,
    error: result.error,
  });
  if (result.release) {
    await AsyncStorage.setItem(
      UPDATE_CACHE_KEY,
      JSON.stringify({ checkedAt: now, release: result.release }),
    ).catch(() => undefined);
  }
  return result;
}

export function UpdateDialog({
  release,
  visible,
  onClose,
}: {
  release: LatestRelease;
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const items = parseChangelog(release.body, release.version);
  const date = formatReleaseDate(release.publishedAt);
  const current = currentAppVersion();

  const openRelease = () => {
    onClose();
    void Linking.openURL(release.htmlUrl).catch(() => undefined);
  };
  const ignoreVersion = () => {
    onClose();
    void AsyncStorage.setItem(UPDATE_IGNORED_KEY, release.version).catch(() => undefined);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <Text style={[styles.title, { color: colors.text }]}>发现新版本 v{release.version}</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            当前版本 v{current ?? '—'}
            {date ? ` · ${date}` : ''}
          </Text>
          {items.length > 0 ? (
            <ScrollView style={styles.notes} showsVerticalScrollIndicator={false}>
              {items.map((item, i) => (
                <Text key={i} style={[styles.item, { color: colors.textSecondary }]}>
                  · {item}
                </Text>
              ))}
            </ScrollView>
          ) : null}
          <Button title="打开最新 Release" onPress={openRelease} style={styles.primary} />
          <View style={styles.actions}>
            <Button title="暂不更新" variant="ghost" style={styles.action} onPress={onClose} />
            <Button title="忽略该版本" variant="ghost" style={styles.action} onPress={ignoreVersion} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Checks for a newer release once per app open (query throttled by a 6h
 * cache) and prompts when one exists. Runs for guests too; display waits
 * until the session is known so it never covers the login screen. The
 * GitHub API is tried first with a jsDelivr CDN fallback, since direct
 * api.github.com access often times out on mainland networks — that
 * silent failure is why the prompt could go missing entirely. Every
 * attempt records a status the settings page can show.
 */
export function UpdatePrompt() {
  const hydrated = useSession((s) => s.hydrated);
  const token = useSession((s) => s.token);
  const guest = useSession((s) => s.guest);
  const [release, setRelease] = useState<LatestRelease | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const checkedRef = useRef(false);

  useEffect(() => {
    if (checkedRef.current) return;
    checkedRef.current = true;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const [cacheRaw, ignored] = await AsyncStorage.multiGet([UPDATE_CACHE_KEY, UPDATE_IGNORED_KEY]);
          const cache = parseUpdateCache(cacheRaw[1]);
          let latest: LatestRelease | null;
          if (isCacheFresh(cache, Date.now())) {
            latest = cache?.release ?? null;
          } else {
            const result = await fetchLatestRelease();
            const now = Date.now();
            await recordUpdateStatus({
              checkedAt: now,
              ok: !!result.release,
              source: result.source,
              latestVersion: result.release?.version ?? null,
              error: result.error,
            });
            if (result.release) {
              latest = result.release;
              await AsyncStorage.setItem(
                UPDATE_CACHE_KEY,
                JSON.stringify({ checkedAt: now, release: latest }),
              ).catch(() => undefined);
            } else {
              // Query failed: fall back to the stale cache rather than
              // suppressing a known update; retry next open.
              latest = cache?.release ?? null;
            }
          }
          const prompt = decideUpdate({
            currentVersion: currentAppVersion(),
            latest,
            ignoredVersion: normalizeVersion(ignored[1]),
          });
          if (prompt) setRelease(prompt);
        } catch {
          // Never let update checking disturb startup.
        }
      })();
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  if (!release) return null;
  const visible = !dismissed && hydrated && (!!token || guest);
  return <UpdateDialog release={release} visible={visible} onClose={() => setDismissed(true)} />;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 16,
  },
  title: { fontSize: 19, fontWeight: '700' },
  subtitle: { fontSize: 13, marginTop: 4 },
  notes: { maxHeight: 220, marginTop: 14 },
  item: { fontSize: 14, lineHeight: 24 },
  primary: { marginTop: 18 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  action: { flex: 1 },
});
