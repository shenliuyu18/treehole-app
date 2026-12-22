import { useState } from 'react';

export interface ConfirmSpec {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmModal({ spec, onClose }: { spec: ConfirmSpec; onClose: () => void }) {
  const [busy, setBusy] = useState(false);

  const ok = async () => {
    setBusy(true);
    try {
      await spec.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal confirm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="confirm-title">{spec.title}</div>
        {spec.message ? <div className="confirm-message">{spec.message}</div> : null}
        <div className="confirm-actions">
          <button className="btn-ghost" onClick={onClose} disabled={busy}>取消</button>
          <button className={spec.danger ? 'btn-danger' : 'btn-primary btn-inline'} onClick={ok} disabled={busy}>
            {busy ? '处理中…' : (spec.confirmLabel || '确定')}
          </button>
        </div>
      </div>
    </div>
  );
}
