import React from 'react';
import type { AiProvider, AiResult, TabId } from '../types';
import { Panel, Pill, Icon } from '../components/ui';
import { timeAgo } from '../lib/format';

interface Props {
  ai: AiResult | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenTab: (tab: TabId) => void;
  onCopy: (text: string, label: string) => void;
  onOpenUrl: (url: string) => void;
}

function statusTone(p: AiProvider): 'ok' | 'warn' | 'bad' | 'muted' | 'info' {
  if (p.status === 'online' || p.status === 'configured') return 'ok';
  if (p.status === 'empty') return 'warn';
  if (p.kind === 'cloud' && p.status === 'not-configured') return 'muted';
  return 'bad';
}

function statusLabel(p: AiProvider): string {
  switch (p.status) {
    case 'online': return 'ONLINE';
    case 'empty': return 'RUNNING · NO MODELS';
    case 'offline': return 'OFFLINE';
    case 'configured': return 'KEY DETECTED';
    default: return 'NOT CONFIGURED';
  }
}

function ProviderCard({ p, onCopy, onOpenUrl }: { p: AiProvider; onCopy: (text: string, label: string) => void; onOpenUrl: (url: string) => void }) {
  return (
    <div className={`ai-card ai-${p.kind}`}>
      <div className="ai-card-head">
        <div className="ai-name">
          {p.kind === 'local' ? <Icon name="services" size={14} /> : p.kind === 'custom' ? <Icon name="bolt" size={14} /> : <Icon name="ai" size={14} />}
          {p.name}
          <span className="ai-kind">{p.kind === 'local' ? 'LOCAL SERVER' : p.kind === 'custom' ? 'CUSTOM ENDPOINT' : 'CLOUD'}</span>
        </div>
        <Pill tone={statusTone(p)}>{statusLabel(p)}</Pill>
      </div>
      {p.url && (
        <div className="ai-url-row">
          <span className="ai-url mono">{p.url}</span>
          <button className="icon-btn" title={`Copy ${p.url}`} onClick={() => onCopy(p.url as string, 'URL')}>
            <Icon name="copy" size={12} />
          </button>
          <button className="icon-btn" title={`Open ${p.url} in browser`} onClick={() => onOpenUrl(p.url as string)}>
            <Icon name="external" size={12} />
          </button>
        </div>
      )}
      {p.envVar && (
        <div className="ai-env">
          <span className="mono">env: {p.envVar}</span>
        </div>
      )}
      <div className="ai-detail">{p.detail}</div>
      {p.models.length > 0 && (
        <div className="model-chips">
          {p.models.slice(0, 8).map((m) => (
            <span className="chip chip-model" key={m} title={m}>
              {m}
            </span>
          ))}
          {p.models.length > 8 && <span className="chip">+{p.models.length - 8} more</span>}
        </div>
      )}
    </div>
  );
}

export default function AiView({ ai, loading, onRefresh, onOpenTab, onCopy, onOpenUrl }: Props) {
  const providers = ai?.providers || [];
  const local = providers.filter((p) => p.kind === 'local');
  const custom = providers.filter((p) => p.kind === 'custom');
  const cloud = providers.filter((p) => p.kind === 'cloud');
  const localOnline = local.filter((p) => p.status === 'online').length;
  const keysSet = cloud.filter((p) => p.status === 'configured').length;
  const customOnline = custom.filter((p) => p.status === 'online').length;

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1 className="view-title">AI PROVIDERS</h1>
          <p className="view-desc">Local inference servers, custom OpenAI-compatible endpoints and cloud API keys. ZERO DESK reads key presence from environment variables and never displays or stores key values.</p>
        </div>
        <div className="view-meta">
          <button className="btn" onClick={onRefresh} disabled={loading}>
            <Icon name="refresh" size={14} className={loading ? 'spin' : ''} /> {loading ? 'PROBING…' : 'REFRESH'}
          </button>
        </div>
      </div>

      <div className="ai-summary">
        <div className="ai-summary-card">
          <div className="stat-label">LOCAL SERVERS ONLINE</div>
          <div className="stat-value c-cyan">{localOnline} / {local.length}</div>
          <div className="stat-hint">Ollama :11434 · LM Studio :1234</div>
        </div>
        <div className="ai-summary-card">
          <div className="stat-label">CLOUD KEYS DETECTED</div>
          <div className="stat-value c-magenta">{keysSet} / {cloud.length}</div>
          <div className="stat-hint">Read from the environment of this session</div>
        </div>
        <div className="ai-summary-card">
          <div className="stat-label">CUSTOM ENDPOINTS ONLINE</div>
          <div className="stat-value c-green">{customOnline} / {custom.length}</div>
          <div className="stat-hint">Managed in Settings → AI endpoints</div>
        </div>
        <div className="ai-summary-card">
          <div className="stat-label">LAST PROBE</div>
          <div className="stat-value">{ai ? timeAgo(ai.ts) : '—'}</div>
          <div className="stat-hint">HTTP probes with a 2.5 second timeout</div>
        </div>
      </div>

      <div className="grid">
        <Panel className="col-12" title="LOCAL INFERENCE SERVERS" subtitle="Detected on the loopback interface" accent="cyan">
          {!ai ? (
            <div className="empty">Probing local ports…</div>
          ) : (
            <div className="ai-grid">
              {local.map((p) => (
                <ProviderCard key={p.id} p={p} onCopy={onCopy} onOpenUrl={onOpenUrl} />
              ))}
            </div>
          )}
        </Panel>

        <Panel
          className="col-12"
          title="CUSTOM OPENAI-COMPATIBLE ENDPOINTS"
          accent="green"
          right={
            <button className="link-btn" onClick={() => onOpenTab('settings')}>
              MANAGE <Icon name="external" size={11} />
            </button>
          }
        >
          {!ai ? (
            <div className="empty">Probing endpoints…</div>
          ) : custom.length === 0 ? (
            <div className="empty small">
              No custom endpoints configured. Add a URL such as <code>http://127.0.0.1:8000/v1</code> or a remote relay in Settings.
            </div>
          ) : (
            <div className="ai-grid">
              {custom.map((p) => (
                <ProviderCard key={p.id} p={p} onCopy={onCopy} onOpenUrl={onOpenUrl} />
              ))}
            </div>
          )}
        </Panel>

        <Panel className="col-12" title="CLOUD PROVIDERS" subtitle="Key presence only — values are never shown" accent="magenta">
          {!ai ? (
            <div className="empty">Reading environment…</div>
          ) : (
            <div className="ai-grid ai-grid-cloud">
              {cloud.map((p) => (
                <ProviderCard key={p.id} p={p} onCopy={onCopy} onOpenUrl={onOpenUrl} />
              ))}
            </div>
          )}
          <div className="source-note">
            Environment variables are read when the app starts. Set a variable, then restart ZERO DESK to detect it. Restart from the same terminal or system environment that holds the key.
          </div>
        </Panel>
      </div>
    </div>
  );
}
