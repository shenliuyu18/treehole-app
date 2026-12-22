import { useState } from 'react';
import JSEncrypt from 'jsencrypt';

const JSEncryptAny = JSEncrypt as any;

export default function RsaTool({ onClose }: { onClose: () => void }) {
  const [pub, setPub] = useState('');
  const [priv, setPriv] = useState('');
  const [plain, setPlain] = useState('');
  const [cipher, setCipher] = useState('');
  const [status, setStatus] = useState('');

  const gen = () => {
    try {
      const crypt = new JSEncryptAny({ default_key_size: 1024 });
      crypt.getKey();
      setPub(crypt.getPublicKey());
      setPriv(crypt.getPrivateKey());
      setStatus('已生成 RSA 1024 位密钥对');
    } catch (e: any) {
      setStatus('生成失败：' + (e?.message || e));
    }
  };

  const encrypt = () => {
    try {
      if (!pub.trim()) { setStatus('请先填写/生成公钥'); return; }
      const e = new JSEncryptAny();
      e.setPublicKey(pub);
      const out = e.encrypt(plain);
      if (out) { setCipher(out); setStatus('已用公钥加密'); } else { setStatus('加密失败（内容为空或公钥无效）'); }
    } catch (err: any) { setStatus('加密失败：' + (err?.message || err)); }
  };

  const decrypt = () => {
    try {
      if (!priv.trim()) { setStatus('请先填写/生成私钥'); return; }
      const d = new JSEncryptAny();
      d.setPrivateKey(priv);
      const out = d.decrypt(cipher);
      if (typeof out === 'string' && out) { setPlain(out); setStatus('已解密'); } else { setStatus('解密失败（密文或私钥无效）'); }
    } catch (err: any) { setStatus('解密失败：' + (err?.message || err)); }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><span>RSA 工具（PKCS#1 v1.5）</span><button className="modal-x" onClick={onClose}>×</button></div>

        <div className="field">
          <div className="label">公钥</div>
          <textarea className="compose-text" rows={3} value={pub} onChange={(e) => setPub(e.target.value)} placeholder="-----BEGIN PUBLIC KEY-----" />
        </div>
        <div className="field">
          <div className="label">私钥</div>
          <textarea className="compose-text" rows={3} value={priv} onChange={(e) => setPriv(e.target.value)} placeholder="-----BEGIN RSA PRIVATE KEY-----" />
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
          <button className="btn-ghost" onClick={gen}>生成密钥对</button>
          <button className="btn-ghost" onClick={encrypt}>加密</button>
          <button className="btn-ghost" onClick={decrypt}>解密</button>
        </div>
        {status ? <div className="profile-sub" style={{ marginTop: 10 }}>{status}</div> : null}
      </div>
    </div>
  );
}
