import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../store/prefs';
import { useSession } from '../store/session';
import {
  decideUpdate,
  formatReleaseDate,
  isCacheFresh,
  normalizeVersion,
  parseChangelog,
  parseLatestRelease,
  parseUpdateCache,
  UPDATE_API_URL,
  UPDATE_CACHE_KEY,
  UPDATE_IGNORED_KEY,
  type LatestRelease,
} from '../utils/update';
import { Button } from './Button';

function currentVersion(): string | null {
  return normalizeVersion(Constants.expoConfig?.version);
}

async function fetchLatestRelease(): Promise<LatestRelease | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(UPDATE_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return parseLatestRelease(await res.json());
  } catch {
    // Offline / GitHub unreachable (common on some networks): stay silent.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks GitHub Releases once per app open (query throttled by a 6h cache,
 * so the unauthenticated 60 req/h/IP limit is a non-issue) and prompts when
 * a newer version exists. Runs for guests too; display waits until the
 * session is known so it never covers the login screen.
 */
export function UpdatePrompt() {
  const { colors } = useTheme();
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
          const [cacheRaw, ignored] = await AsyncStorage.multiGet([
            UPDATE_CACHE_KEY,
            UPDATE_IGNORED_KEY,
          ]);
          const cache = parseUpdateCache(cacheRaw[1]);
          let latest: LatestRelease | null;
          if (isCacheFresh(cache, Date.now())) {
            latest = cache?.release ?? null;
          } else {
            latest = await fetchLatestRelease();
            if (latest) {
              await AsyncStorage.setItem(
                UPDATE_CACHE_KEY,
                JSON.stringify({ checkedAt: Date.now(), release: latest }),
              ).catch(() => undefined);
            } else {
              // Query failed: fall back to the stale cache rather than
              // suppressing a known update; retry next open.
              latest = cache?.release ?? null;
            }
          }
          const prompt = decideUpdate({
            currentVersion: currentVersion(),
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

  const visible = !!release && !dismissed && hydrated && (!!token || guest);
  if (!release) return null;

  const items = parseChangelog(release.body, release.version);
  const date = formatReleaseDate(release.publishedAt);
  const current = currentVersion();

  const openRelease = () => {
    setDismissed(true);
    void Linking.openURL(release.htmlUrl).catch(() => undefined);
  };
  const ignoreVersion = () => {
    setDismissed(true);
    void AsyncStorage.setItem(UPDATE_IGNORED_KEY, release.version).catch(() => undefined);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setDismissed(true)}>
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
            <Button title="暂不更新" variant="ghost" style={styles.action} onPress={() => setDismissed(true)} />
            <Button title="忽略该版本" variant="ghost" style={styles.action} onPress={ignoreVersion} />
          </View>
        </View>
      </View>
    </Modal>
  );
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
