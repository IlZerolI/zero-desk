import React, { useState } from 'react';
import type { AiEndpoint, AppConfig, ProjectScanResult } from '../types';
import { Panel, Pill, Icon } from '../components/ui';

const TERMINALS = [
  { id: 'cmd', name: 'Command Prompt', meta: 'cmd /k' },
  { id: 'powershell', name: 'PowerShell', meta: 'powershell -NoExit' },
  { id: 'wt', name: 'Windows Terminal', meta: 'wt -d <folder>' },
];

interface Props {
  config: AppConfig | null;
  projects: ProjectScanResult | null;
  onUpdate: (patch: Partial<AppConfig>) => Promise<void>;
  onRescan: () => void;
  onToast: (text: string, tone?: 'ok' | 'err') => void;
}

export default function SettingsView({ config, projects, onUpdate, onRescan, onToast }: Props) {
  const [newDir, setNewDir] = useState('');
  const [epName, setEpName] = useState('');
  const [epUrl, setEpUrl] = useState('');
  const [epEnv, setEpEnv] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  if (!config) {
    return (
      <div className="view">
        <Panel title="SETTINGS">
          <div className="empty">Loading configuration…</div>
        </Panel>
      </div>
    );
  }

  const editors = projects?.editors || [];
  const activeEditors = projects?.activeEditors || [];

  const addDir = async (dir?: string) => {
    const value = (dir ?? newDir).trim();
    if (!value) return;
    if (!/^[a-zA-Z]:[\\/]/.test(value) && !value.startsWith('\\\\')) {
      onToast('Enter a full Windows path, for example C:\\Users\\Zero\\PROJECTS', 'err');
      return;
    }
    if (config.projectDirs.some((d) => d.toLowerCase() === value.toLowerCase())) {
      onToast('That directory is already in the list', 'err');
      return;
    }
    setSaving(true);
    try {
      await onUpdate({ projectDirs: [...config.projectDirs, value] });
      setNewDir('');
      onToast('Project directory added');
    } finally {
      setSaving(false);
    }
  };

  const pickDir = async () => {
    const picked = await window.zero.pickFolder();
    if (picked) await addDir(picked);
  };

  const removeDir = async (dir: string) => {
    setSaving(true);
    try {
      await onUpdate({ projectDirs: config.projectDirs.filter((d) => d !== dir) });
      onToast('Project directory removed');
    } finally {
      setSaving(false);
    }
  };

  const setEditor = async (id: string) => {
    await onUpdate({ editor: id });
    onToast(`Default editor set to ${editors.find((e) => e.id === id)?.name || id}`);
  };

  const setInterval = async (ms: number) => {
    await onUpdate({ metricsIntervalMs: ms });
    onToast(`Telemetry refresh set to ${ms / 1000}s`);
  };

  const setTerminal = async (id: string) => {
    await onUpdate({ terminal: id });
    onToast(`Default terminal set to ${TERMINALS.find((t) => t.id === id)?.name || id}`);
  };

  const setTheme = async (theme: 'dark' | 'light') => {
    await onUpdate({ theme });
    onToast(`Theme set to ${theme}`);
  };

  const testEndpoint = async (url: string, envVar: string) => {
    if (!url.trim()) {
      setTestResult({ ok: false, text: 'Enter a URL first.' });
      return false;
    }
    if (!/^https?:\/\//i.test(url.trim())) {
      setTestResult({ ok: false, text: 'URL must start with http:// or https://' });
      return false;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await window.zero.probeProvider({ url: url.trim(), apiKeyEnv: envVar.trim() });
      if (res.ok) {
        setTestResult({
          ok: true,
          text: `Reachable · ${res.modelCount ?? 0} model${res.modelCount === 1 ? '' : 's'} found${res.keyPresent ? ' · API key sent' : ''}${res.models && res.models.length ? ` (${res.models.slice(0, 3).join(', ')}…)` : ''}`,
        });
        return true;
      }
      setTestResult({ ok: false, text: res.error || 'Endpoint did not answer.' });
      return false;
    } catch (err) {
      setTestResult({ ok: false, text: err instanceof Error ? err.message : 'Probe failed.' });
      return false;
    } finally {
      setTesting(false);
    }
  };

  const addEndpoint = async () => {
    const url = epUrl.trim().replace(/\/+$/, '');
    if (!epName.trim()) {
      onToast('Give the endpoint a name', 'err');
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      onToast('URL must start with http:// or https://', 'err');
      return;
    }
    const envName = epEnv.trim();
    if (envName && !/^[A-Z][A-Z0-9_]*_(API_KEY|KEY|TOKEN|SECRET)$/.test(envName)) {
      onToast('Key env var must be UPPER_SNAKE_CASE and end in _API_KEY, _KEY, _TOKEN or _SECRET', 'err');
      return;
    }
    if (config.aiEndpoints.some((e) => e.url.toLowerCase() === url.toLowerCase())) {
      onToast('That endpoint already exists', 'err');
      return;
    }
    const endpoint: AiEndpoint = { name: epName.trim().slice(0, 60), url, apiKeyEnv: envName };
    setSaving(true);
    try {
      await onUpdate({ aiEndpoints: [...config.aiEndpoints, endpoint] });
      setEpName('');
      setEpUrl('');
      setEpEnv('');
      setTestResult(null);
      onToast('AI endpoint added');
    } finally {
      setSaving(false);
    }
  };

  const removeEndpoint = async (url: string) => {
    setSaving(true);
    try {
      await onUpdate({ aiEndpoints: config.aiEndpoints.filter((e) => e.url !== url) });
      onToast('AI endpoint removed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1 className="view-title">SETTINGS</h1>
          <p className="view-desc">
            Configuration is saved locally to <code>%APPDATA%\ZERO DESK\zero-desk.config.json</code>. Scanning a project directory only reads it. Press <kbd className="kbd">Ctrl K</kbd> for the command palette and <kbd className="kbd">Ctrl 1…7</kbd> to switch views.
          </p>
        </div>
      </div>

      <div className="grid">
        {/* Project directories */}
        <Panel className="col-7" title="PROJECT DIRECTORIES" subtitle="Folders scanned for repositories and projects" accent="cyan">
          <ul className="dir-list">
            {config.projectDirs.map((d) => {
              const err = projects?.errors.find((e) => e.path === d);
              return (
                <li key={d} className="dir-row">
                  <Icon name="folder" size={14} />
                  <code className="dir-path">{d}</code>
                  {err ? <Pill tone="bad">ERROR</Pill> : <Pill tone="ok">OK</Pill>}
                  <button className="icon-btn danger" title="Remove directory" onClick={() => removeDir(d)} disabled={saving}>
                    <Icon name="trash" size={14} />
                  </button>
                </li>
              );
            })}
            {config.projectDirs.length === 0 && <li className="empty small">No directories configured. Add one below.</li>}
          </ul>
          {projects && projects.errors.length > 0 && (
            <div className="notice notice-warn">
              <Icon name="warn" size={14} />
              <span>{projects.errors.map((e) => `${e.path} — ${e.message}`).join(' · ')}</span>
            </div>
          )}
          <div className="form-row">
            <input className="input grow" value={newDir} onChange={(e) => setNewDir(e.target.value)} placeholder="C:\Users\Zero\OneDrive\Desktop\PROJECTS" onKeyDown={(e) => e.key === 'Enter' && addDir()} />
            <button className="btn" onClick={() => addDir()} disabled={saving || !newDir.trim()}>
              <Icon name="plus" size={14} /> ADD
            </button>
            <button className="btn btn-primary" onClick={pickDir} disabled={saving}>
              <Icon name="folder" size={14} /> BROWSE…
            </button>
          </div>
          <div className="source-note">
            ZERO DESK checks direct sub-folders for markers such as <code>.git</code>, <code>package.json</code>, <code>Cargo.toml</code>, Python files, solutions and Unreal projects. Git commands run read-only with optional locks disabled.
            {projects && (
              <>
                {' '}
                Current scan: {projects.total} projects, {projects.gitCount} Git repositories.{' '}
                <button className="link-btn" onClick={onRescan}>
                  RESCAN NOW
                </button>
              </>
            )}
          </div>
        </Panel>

        {/* Workspace defaults */}
        <Panel className="col-5" title="WORKSPACE DEFAULTS" subtitle="Editor, terminal, theme and telemetry" accent="magenta">
          <div className="sub-head">DEFAULT EDITOR</div>
          <ul className="radio-list">
            {editors.map((e) => (
              <li key={e.id}>
                <button
                  className={`radio-row ${config.editor === e.id ? 'selected' : ''} ${e.available ? '' : 'disabled'}`}
                  disabled={!e.available}
                  onClick={() => setEditor(e.id)}
                  title={e.available ? `Use ${e.name}` : `${e.bin} was not found on PATH`}
                >
                  <span className={`radio-dot ${config.editor === e.id ? 'on' : ''}`} />
                  <span className="radio-name">{e.name}</span>
                  <span className="radio-meta mono">{e.available ? e.bin : 'not on PATH'}</span>
                </button>
              </li>
            ))}
            {editors.length === 0 && <li className="empty small">Checking editors…</li>}
          </ul>
          <div className="source-note">
            {activeEditors.length > 0
              ? `Detected: ${activeEditors.map((e) => e.name).join(', ')}.`
              : 'No supported editor CLI was found on PATH. Install VS Code and enable the “code” shell command.'}
          </div>

          <div className="sub-head mt-16">DEFAULT TERMINAL</div>
          <ul className="radio-list">
            {TERMINALS.map((t) => (
              <li key={t.id}>
                <button className={`radio-row ${config.terminal === t.id ? 'selected' : ''}`} onClick={() => setTerminal(t.id)} title={`Use ${t.name}`}>
                  <span className={`radio-dot ${config.terminal === t.id ? 'on' : ''}`} />
                  <span className="radio-name">{t.name}</span>
                  <span className="radio-meta mono">{t.meta}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="source-note">Used by Open Terminal and the Terminal action in the command palette.</div>

          <div className="sub-head mt-16">APPEARANCE</div>
          <div className="seg">
            {(['dark', 'light'] as const).map((t) => (
              <button key={t} className={`seg-btn ${config.theme === t ? 'active' : ''}`} onClick={() => setTheme(t)}>
                <Icon name={t === 'dark' ? 'moon' : 'sun'} size={11} /> {t.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="source-note">Both themes are tuned for contrast. Toggle quickly from the title bar or the command palette.</div>

          <div className="sub-head mt-16">TELEMETRY INTERVAL</div>
          <div className="seg">
            {[1000, 2000, 5000, 10000].map((ms) => (
              <button key={ms} className={`seg-btn ${config.metricsIntervalMs === ms ? 'active' : ''}`} onClick={() => setInterval(ms)}>
                {ms / 1000}s
              </button>
            ))}
          </div>
          <div className="source-note">History keeps the latest 180 samples (about 6 minutes at 2s, 12 minutes at 5s). Samples can arrive slower than the interval when GPU counters are slow to read.</div>
        </Panel>

        {/* AI endpoints */}
        <Panel className="col-12" title="AI ENDPOINTS" subtitle="Custom OpenAI-compatible servers (local or remote)" accent="green">
          {config.aiEndpoints.length === 0 ? (
            <div className="empty small">No custom endpoints yet. Add one below. Ollama and LM Studio are detected automatically on their default ports.</div>
          ) : (
            <ul className="endpoint-list">
              {config.aiEndpoints.map((e) => (
                <li key={e.url} className="endpoint-row">
                  <div className="endpoint-main">
                    <div className="endpoint-name">
                      {e.name} {e.apiKeyEnv && <span className="mono muted">key env: {e.apiKeyEnv}</span>}
                    </div>
                    <code className="endpoint-url">{e.url}</code>
                  </div>
                  <button
                    className="btn btn-sm"
                    disabled={testing}
                    onClick={async () => {
                      const ok = await testEndpoint(e.url, e.apiKeyEnv);
                      onToast(ok ? `${e.name} is reachable` : `${e.name} did not answer`, ok ? 'ok' : 'err');
                    }}
                  >
                    <Icon name="bolt" size={12} /> TEST
                  </button>
                  <button className="icon-btn danger" title="Remove endpoint" onClick={() => removeEndpoint(e.url)} disabled={saving}>
                    <Icon name="trash" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="sub-head mt-16">ADD ENDPOINT</div>
          <div className="form-grid">
            <label>
              <span>NAME</span>
              <input className="input" value={epName} onChange={(e) => setEpName(e.target.value)} placeholder="Local vLLM" />
            </label>
            <label>
              <span>BASE URL</span>
              <input className="input" value={epUrl} onChange={(e) => setEpUrl(e.target.value)} placeholder="http://127.0.0.1:8000/v1" />
            </label>
            <label>
              <span>API KEY ENV VAR (OPTIONAL)</span>
              <input className="input" value={epEnv} onChange={(e) => setEpEnv(e.target.value)} placeholder="MY_LLM_API_KEY" />
            </label>
          </div>
          <div className="form-row">
            <button className="btn" onClick={() => testEndpoint(epUrl, epEnv)} disabled={testing || !epUrl.trim()}>
              <Icon name="bolt" size={14} /> {testing ? 'TESTING…' : 'TEST CONNECTION'}
            </button>
            <button className="btn btn-primary" onClick={addEndpoint} disabled={saving || !epName.trim() || !epUrl.trim()}>
              <Icon name="plus" size={14} /> ADD ENDPOINT
            </button>
            {testResult && (
              <span className={`test-result ${testResult.ok ? 'ok' : 'err'}`}>
                <Icon name={testResult.ok ? 'check' : 'warn'} size={13} /> {testResult.text}
              </span>
            )}
          </div>
          <div className="source-note">
            ZERO DESK probes <code>GET {epUrl.trim() || '<base-url>'}/models</code> and also tries <code>/v1/models</code>. If you name an API key env var and that variable is set, the key is sent as a Bearer token and never stored in the config file.
          </div>
        </Panel>

        {/* About */}
        <Panel className="col-12" title="ABOUT ZERO DESK" accent="amber">
          <div className="about-grid">
            <div><span>Version</span><b>1.2.0</b></div>
            <div><span>Runtime</span><b>Electron · Chromium · Node</b></div>
            <div><span>Config file</span><b className="mono">%APPDATA%\ZERO DESK\zero-desk.config.json</b></div>
            <div><span>Shortcuts</span><b>Ctrl K palette · Ctrl 1…7 views · Esc closes dialogs</b></div>
            <div><span>Diagnostics</span><b>Press F12 to toggle developer tools</b></div>
            <div><span>Telemetry sources</span><b>Windows APIs, nvidia-smi, GPU performance counters, netstat, git</b></div>
            <div><span>Data policy</span><b>Everything stays on this computer. No analytics, no cloud calls except the AI probes you configure.</b></div>
            <div><span>Activity history</span><b>The latest 100 actions are stored in the local config file</b></div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
