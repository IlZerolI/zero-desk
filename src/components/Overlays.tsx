import React from 'react';
import { Icon } from './ui';

export interface ConfirmSpec {
  title: string;
  description: string;
  details?: { label: string; value: string }[];
  code?: string;
  confirmLabel: string;
  danger?: boolean;
  run: () => Promise<boolean> | boolean;
}

export function ConfirmDialog({
  spec,
  running,
  onCancel,
  onConfirm,
}: {
  spec: ConfirmSpec;
  running: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={() => !running && onCancel()}>
      <div
        className={`modal ${spec.danger ? 'modal-danger' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={spec.title}
      >
        <div className="modal-head">
          <h2>
            <Icon name={spec.danger ? 'warn' : 'play'} size={13} /> {spec.title}
          </h2>
          <button className="icon-btn" onClick={onCancel} disabled={running} title="Close">
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="modal-body">
          <p className="modal-desc">{spec.description}</p>
          {spec.details && spec.details.length > 0 && (
            <div className="confirm-grid">
              {spec.details.map((d) => (
                <div key={d.label}>
                  <span>{d.label}</span>
                  <b>{d.value}</b>
                </div>
              ))}
            </div>
          )}
          {spec.code && (
            <div className="confirm-cmd">
              <code>{spec.code}</code>
            </div>
          )}
          <div className="modal-actions">
            <button className="btn" onClick={onCancel} disabled={running}>
              CANCEL
            </button>
            <button className={`btn ${spec.danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={running}>
              {running ? 'WORKING…' : spec.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface OutputSpec {
  title: string;
  subtitle?: string;
  text: string;
  ok: boolean;
}

export function OutputModal({
  out,
  onClose,
  onCopy,
}: {
  out: OutputSpec;
  onClose: () => void;
  onCopy: (text: string, label: string) => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-output" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={out.title}>
        <div className="modal-head">
          <h2>
            {out.title}
            {out.subtitle ? <span className="modal-head-sub">{out.subtitle}</span> : null}
          </h2>
          <div className="modal-head-actions">
            <button className="btn btn-sm" onClick={() => onCopy(out.text, 'Output')}>
              <Icon name="copy" size={12} /> COPY
            </button>
            <button className="icon-btn" onClick={onClose} title="Close">
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>
        <div className="modal-body">
          {!out.ok && (
            <div className="notice notice-warn">
              <Icon name="warn" size={14} />
              <span>The command finished with an error. Output is shown below.</span>
            </div>
          )}
          <pre className="output-pre">{out.text}</pre>
        </div>
      </div>
    </div>
  );
}
