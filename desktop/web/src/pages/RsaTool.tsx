import { useState } from 'react';
import {
  createKeyRecord,
  decryptWithPrivateKey,
  encryptWithPublicKey,
  generateKeyPair,
  loadKeyRecords,
  normalizePem,
  publicKeyFromPrivate,
  saveKeyRecords,
  type RsaKeyRecord,
} from '../lib/rsa';
import { useToast } from '../lib/toast';

export default function RsaTool({
  onClose,
  initialCipher,
  initialPublicKey,
}: {
  onClose: () => void;
  initialCipher?: string;
  initialPublicKey?: string;
}) {
  const toast = useToast();
  const [keys, setKeys] = useState<RsaKeyRecord[]>(loadKeyRecords);
  const [selectedId, setSelectedId] = useState('');
  const [label, setLabel] = useState('');
  const [bits, setBits] = useState<1024 | 2048>(2048);
  const [pub, setPub] = useState(initialPublicKey ?? '');
  const [priv, setPriv] = useState('');
  const [plain, setPlain] = useState('');
  const [cipher, setCipher] = useState(initialCipher ?? '');
  const [status, setStatus] = useState('');

  const persist = (next: RsaKeyRecord[]) => {
    setKeys(next);
    saveKeyRecords(next);
  };

  const selectKey = (record: RsaKeyRecord) => {
    setSelectedId(record.id);
    setPub(record.publicKey);
    setPriv(record.privateKey);
    setLabel(record.label);
  };

  const gen = () => {
    try {
      setStatus('正在生成密钥…');
      const pair = generateKeyPair(bits);
      const record = createKeyRecord({
        label: label.trim() || `密钥 ${keys.length + 1}`,
        publicKey: pair.publicKey,
        privateKey: pair.privateKey,
      });
      persist([...keys, record]);
      setSelectedId(record.id);
      setPub(pair.publicKey);
      setPriv(pair.privateKey);
      setStatus(`已生成并保存 RSA ${bits} 位密钥对`);
    } catch (e) {
      setStatus('生成失败：' + (e instanceof Error ? e.message : String(e)));
    }
  };

  const importKey = () => {
    const pubPem = pub.trim() ? normalizePem(pub, 'PUBLIC') : null;
    const privPem = priv.trim() ? normalizePem(priv, 'PRIVATE') : null;
    const finalPriv = privPem ?? '';
    const finalPub = pubPem ?? (finalPriv ? publicKeyFromPrivate(finalPriv) : null);
    if (!finalPriv && !finalPub) {
      setStatus('导入失败：未识别到有效的公钥或私钥');
      return;
    }
    const record = createKeyRecord({
      label: label.trim() || `导入密钥 ${keys.length + 1}`,
      publicKey: finalPub ?? '',
      privateKey: finalPriv,
    });
    persist([...keys, record]);
    setSelectedId(record.id);
    setPub(record.publicKey);
    setPriv(record.privateKey);
    setStatus(`已导入并保存：${record.label}`);
  };

  const removeKey = (id: string) => {
    const next = keys.filter((k) => k.id !== id);
    persist(next);
    if (selectedId === id) {
      setSelectedId('');
      setPub('');
      setPriv('');
    }
    setStatus('已删除密钥');
  };

  const copy = async (text: string, name: string) => {
    if (!text) { setStatus(`${name}为空`); return; }
    try {
      await navigator.clipboard.writeText(text);
      toast(`已复制${name}`, 'success');
    } catch {
      toast('复制失败', 'error');
    }
  };

  const encrypt = () => {
    try {
      setCipher(encryptWithPublicKey(pub, plain));
      setStatus('已用公钥加密');
    } catch (e) {
      setStatus('加密失败：' + (e instanceof Error ? e.message : String(e)));
    }
  };

  const decrypt = () => {
    const out = decryptWithPrivateKey(priv, cipher);
    if (out) {
      setPlain(out);
      setStatus('已解密');
    } else {
      setStatus('解密失败（密文或私钥无效）');
    }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal rsa-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><span>RSA 工具（PKCS#1 v1.5）</span><button className="modal-x" onClick={onClose}>×</button></div>

        <div className="rsa-section">
          <div className="label">我的密钥（本地保存）</div>
          {keys.length === 0 ? (
            <div className="profile-sub">还没有保存的密钥，可在下方生成或导入。</div>
          ) : (
            <div className="rsa-keys">
              {keys.map((k) => (
                <div key={k.id} className={'rsa-key' + (selectedId === k.id ? ' active' : '')}>
                  <button className="rsa-key-main" onClick={() => selectKey(k)}>
                    <span className="rsa-key-label">{k.label}</span>
                    <span className="rsa-key-sub">{k.publicKey ? '含公钥' : '无公钥'}{k.privateKey ? ' · 含私钥' : ''}</span>
                  </button>
                  <button className="btn-mini" onClick={() => copy(k.publicKey, '公钥')}>复制公钥</button>
                  <button className="btn-mini danger" onClick={() => removeKey(k.id)}>删除</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rsa-section">
          <div className="label">生成 / 导入</div>
          <div className="rsa-row">
            <div className="input-row" style={{ flex: 1 }}>
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="密钥备注（可选）" />
            </div>
            <div className="seg">
              <button className={bits === 1024 ? 'active' : ''} onClick={() => setBits(1024)}>1024</button>
              <button className={bits === 2048 ? 'active' : ''} onClick={() => setBits(2048)}>2048</button>
            </div>
          </div>
          <div className="rsa-actions">
            <button className="btn-ghost" onClick={gen}>生成密钥对</button>
            <button className="btn-ghost" onClick={importKey}>导入下方密钥</button>
          </div>
        </div>

        <div className="field">
          <div className="label">公钥</div>
          <textarea className="compose-text" rows={3} value={pub} onChange={(e) => setPub(e.target.value)} placeholder="-----BEGIN PUBLIC KEY-----" />
        </div>
        <div className="field">
          <div className="label">私钥</div>
          <textarea className="compose-text" rows={3} value={priv} onChange={(e) => setPriv(e.target.value)} placeholder="-----BEGIN RSA PRIVATE KEY-----" />
          <div className="rsa-inline-actions">
            <button className="btn-mini" onClick={() => copy(pub, '公钥')}>复制公钥</button>
            <button className="btn-mini" onClick={() => copy(priv, '私钥')}>复制私钥</button>
          </div>
        </div>

        <div className="field">
          <div className="label">明文</div>
          <textarea className="compose-text" rows={2} value={plain} onChange={(e) => setPlain(e.target.value)} placeholder="要加密的文本" />
        </div>
        <div className="field">
          <div className="label">密文（Base64）</div>
          <textarea className="compose-text" rows={2} value={cipher} onChange={(e) => setCipher(e.target.value)} placeholder="加密结果 / 粘贴密文以解密" />
        </div>

        <div className="rsa-actions">
          <button className="btn-ghost" onClick={encrypt}>加密</button>
          <button className="btn-ghost" onClick={decrypt}>解密</button>
        </div>
        {status ? <div className="profile-sub" style={{ marginTop: 10 }}>{status}</div> : null}
      </div>
    </div>
  );
}
