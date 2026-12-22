import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { IconSchool } from '../lib/icons';

function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
}

function parseCode(u: string): string {
  const m = u.match(/[?&]code=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

export default function LoginPage({ onSignedIn }: { onSignedIn: (token: string) => void }) {
  const [account, setAccount] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const completeJAccount = async (authCode: string) => {
    try {
      const r = await api.loginWithJAccount(authCode, 1);
      if (r.token) onSignedIn(r.token);
      else setErr('jAccount 登录失败：未返回令牌');
    } catch (e) {
      setErr('jAccount 登录失败：' + errorMessage(e));
    }
  };
  const completeRef = useRef(completeJAccount);
  useEffect(() => {
    completeRef.current = completeJAccount;
  });

  useEffect(() => {
    if (!isTauriEnv()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { getCurrent, onOpenUrl } = await import('@tauri-apps/plugin-deep-link');
        const handle = (urls: string[] | null | undefined) => {
          const hit = (urls ?? []).find((u) => u.includes('code='));
          if (!hit) return;
          const c = parseCode(hit);
          if (c) completeRef.current(c);
        };
        try {
          handle(await getCurrent());
        } catch {
          // 忽略冷启动读取失败
        }
        const off = await onOpenUrl((urls) => handle(urls));
        if (disposed) off();
        else unlisten = off;
      } catch {
        // 深链监听失败不阻断其他登录方式
      }
    })();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const send = async () => {
    if (!account.trim()) { setErr('请输入交大邮箱用户名'); return; }
    setBusy(true); setErr('');
    try {
      await api.requestEmailCode(account.trim(), 2);
      setSent(true);
    } catch (e) { setErr('发送失败：' + errorMessage(e)); }
    finally { setBusy(false); }
  };

  const login = async () => {
    if (!code.trim()) { setErr('请输入验证码'); return; }
    setBusy(true); setErr('');
    try {
      const r = await api.loginWithEmail(account.trim(), code.trim(), 2);
      if (!r.token) { setErr('登录失败：未返回令牌'); return; }
      onSignedIn(r.token);
    } catch (e) { setErr('登录失败：' + errorMessage(e)); }
    finally { setBusy(false); }
  };

  const jaccount = async () => {
    setErr('');
    try {
      const cfg = await api.getOAuthConfig({ channel: 0, source: 1 });
      const base = cfg.authorizeUrl || 'https://jaccount.sjtu.edu.cn/oauth2/authorize';
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: cfg.clientId || '',
        redirect_uri: 'treehole-auth://auth/jaccount',
        scope: cfg.scopes && cfg.scopes.length ? cfg.scopes.join(' ') : 'basic',
        state: Math.random().toString(16).slice(2),
      });
      const url = base + (base.includes('?') ? '&' : '?') + params.toString();
      if (isTauriEnv()) {
        const { openUrl } = await import('@tauri-apps/plugin-opener');
        await openUrl(url);
      } else {
        window.open(url, '_blank');
      }
    } catch {
      setErr('jAccount 登录需在桌面客户端内完成');
    }
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <img className="login-logo" src="/app-icon.png" alt="亦可赛艇" />
        <div className="login-title">亦可赛艇</div>
        <div className="login-sub">交大树洞</div>

        <div className="field">
          <div className="label">交大邮箱登录</div>
          <div className="input-row">
            <input
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="电子邮箱"
              autoCapitalize="none"
              spellCheck={false}
              disabled={sent}
            />
            <span className="suffix">@sjtu.edu.cn</span>
          </div>
        </div>

        {sent ? (
          <>
            <div className="field">
              <div className="input-row">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="邮箱收到的验证码"
                  onKeyDown={(e) => { if (e.key === 'Enter') login(); }}
                />
              </div>
            </div>
            <button className="btn-primary" disabled={busy} onClick={login}>{busy ? '登录中…' : '登录'}</button>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <a style={{ color: 'var(--primary)', fontSize: 13, cursor: 'pointer' }} onClick={() => { setSent(false); setCode(''); }}>换个邮箱</a>
            </div>
          </>
        ) : (
          <button className="btn-primary" disabled={busy} onClick={send}>{busy ? '发送中…' : '发送验证码'}</button>
        )}

        {err ? <div className="err">{err}</div> : null}

        <div className="divider">或</div>
        <button className="btn-ghost" onClick={jaccount}><IconSchool size={18} /> 使用 jAccount 登录</button>
        <div className="agree">登录即表示同意亦可赛艇的社区规范。</div>
      </div>
    </div>
  );
}
