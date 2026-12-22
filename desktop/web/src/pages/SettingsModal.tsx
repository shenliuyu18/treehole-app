import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, authOpts, errorMessage } from '../api/client';
import type { Setting } from '../grpc/types';
import { useAllTags, useCategories, useProfile } from '../lib/hooks';
import { isValidWordsRaw, parseIdList, parseWords, serializeIdList, serializeWords } from '../lib/prefs';
import { setThemePreference, useThemePreference, type ThemePreference } from '../lib/theme';
import { useToast } from '../lib/toast';

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>{label}</span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function SettingsForm({ token, cur, onClose }: { token: string; cur?: Setting; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const cats = useCategories(token);
  const tags = useAllTags(token);
  const [words, setWords] = useState<string[]>(() => parseWords(cur?.filteredWords));
  const [wordsInvalid, setWordsInvalid] = useState(() => !isValidWordsRaw(cur?.filteredWords));
  const [wordsDirty, setWordsDirty] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [inactiveRead, setInactiveRead] = useState(cur?.inactiveRead?.value === true);
  const [foldThreads, setFoldThreads] = useState(cur?.hideBadThreads?.value === true);
  const [foldPosts, setFoldPosts] = useState(cur?.hideBadPosts?.value === true);
  const [excludeCategoryIds, setExcludeCategoryIds] = useState<string[]>(() => parseIdList(cur?.filteredCategoryIds));
  const [excludeTagIds, setExcludeTagIds] = useState<string[]>(() => parseIdList(cur?.filteredTagIds));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const addWord = () => {
    const w = newWord.trim();
    if (!w) return;
    if (words.includes(w)) { toast('已有该屏蔽词', 'warning'); return; }
    setWords([...words, w]);
    setWordsDirty(true);
    setWordsInvalid(false);
    setNewWord('');
  };

  const removeWord = (w: string) => {
    setWords(words.filter((x) => x !== w));
    setWordsDirty(true);
    setWordsInvalid(false);
  };

  const toggleId = (list: string[], id: string, setList: (next: string[]) => void) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const save = async () => {
    setBusy(true); setErr('');
    try {
      const filteredWords = wordsDirty
        ? serializeWords(words)
        : wordsInvalid
          ? cur?.filteredWords ?? ''
          : cur?.filteredWords || '[]';
      const setting: Setting = {
        filteredWords,
        filteredCategoryIds: serializeIdList(excludeCategoryIds),
        filteredTagIds: serializeIdList(excludeTagIds),
        inactiveRead: { value: inactiveRead },
        hideBadThreads: { value: foldThreads },
        hideBadPosts: { value: foldPosts },
        enablePushNotifications: cur?.enablePushNotifications,
        enableUtilities: cur?.enableUtilities,
      };
      await api.updateSetting(setting, authOpts(token));
      qc.invalidateQueries({ queryKey: ['profile', token] });
      qc.invalidateQueries({ queryKey: ['threads'] });
      toast('设置已保存', 'success');
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="field" style={{ marginTop: 4 }}>
        <div className="label">显示规则</div>
        <Toggle label="置灰已读主题帖" checked={inactiveRead} onChange={setInactiveRead} />
        <Toggle label="折叠点踩较多的主题" checked={foldThreads} onChange={setFoldThreads} />
        <Toggle label="折叠点踩较多的楼层" checked={foldPosts} onChange={setFoldPosts} />
      </div>

      <div className="field">
        <div className="label">屏蔽词（命中后折叠主题/楼层）</div>
        <div className="word-list">
          {words.length === 0 && <span className="profile-sub">暂无屏蔽词</span>}
          {words.map((w) => (
            <span key={w} className="word-chip">
              {w}
              <button onClick={() => removeWord(w)}>×</button>
            </span>
          ))}
        </div>
        <div className="input-row" style={{ marginTop: 8 }}>
          <input
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addWord(); } }}
            placeholder="输入屏蔽词后回车"
          />
          <button className="btn-mini" onClick={addWord}>添加</button>
        </div>
      </div>

      <div className="field">
        <div className="label">自定义时间线：排除分区</div>
        <div className="chips modal-chips">
          {(cats.data?.categories ?? []).map((c) => {
            const id = c.model?.id || '';
            return (
              <button key={id} className={'chip' + (excludeCategoryIds.includes(id) ? ' active' : '')} onClick={() => toggleId(excludeCategoryIds, id, setExcludeCategoryIds)}>
                {c.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="field">
        <div className="label">自定义时间线：排除标签</div>
        <div className="chips modal-chips">
          {(tags.data?.tags ?? []).map((tag) => {
            const id = tag.model?.id || '';
            return (
              <button key={id} className={'chip' + (excludeTagIds.includes(id) ? ' active' : '')} onClick={() => toggleId(excludeTagIds, id, setExcludeTagIds)}>
                #{tag.name}
              </button>
            );
          })}
        </div>
      </div>

      {err ? <div className="err">{err}</div> : null}
      <button className="btn-primary" disabled={busy} onClick={save}>{busy ? '保存中…' : '保存'}</button>
    </>
  );
}

export default function SettingsModal({ token, onClose }: { token: string; onClose: () => void }) {
  const profile = useProfile(token);
  const themePref = useThemePreference();
  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: '跟随系统' },
    { value: 'light', label: '浅色' },
    { value: 'dark', label: '深色' },
  ];

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><span>偏好设置</span><button className="modal-x" onClick={onClose}>×</button></div>

        <div className="field" style={{ marginTop: 4 }}>
          <div className="label">外观</div>
          <div className="seg seg-wide">
            {themeOptions.map((opt) => (
              <button key={opt.value} className={themePref === opt.value ? 'active' : ''} onClick={() => setThemePreference(opt.value)}>
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {profile.isPending ? (
          <div className="center">加载中…</div>
        ) : profile.isError ? (
          <div className="center">{errorMessage(profile.error)}</div>
        ) : (
          <SettingsForm token={token} cur={profile.data?.setting} onClose={onClose} />
        )}
      </div>
    </div>
  );
}
