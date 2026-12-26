// ZERO DESK - local configuration store (userData/zero-desk.config.json)
const fs = require('fs');
const path = require('path');

const TERMINALS = ['cmd', 'powershell', 'wt'];
const THEMES = ['dark', 'light'];
const MAX_ACTIVITY = 100;
const MAX_ENDPOINTS = 20;
// Only key-like environment variable names may be referenced. A generic name such as PATH
// must never be sent as a Bearer token to a remote endpoint.
const SAFE_ENV_RE = /^[A-Z][A-Z0-9_]{0,63}$/;
const KEY_LIKE_RE = /(_API_KEY|_KEY|_TOKEN|_SECRET)$/;

function safeEnvName(value) {
  const s = typeof value === 'string' ? value.trim() : '';
  return SAFE_ENV_RE.test(s) && KEY_LIKE_RE.test(s) ? s : '';
}

function safeHttpUrl(value) {
  if (typeof value !== 'string') return '';
  const s = value.trim();
  if (!s || s.length > 500 || /[\s"'<>]/.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return s.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function normalizeEndpoints(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    const url = safeHttpUrl(e.url);
    if (!url) continue;
    const key = url.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      name: String(e.name || 'Custom endpoint').slice(0, 60),
      url,
      apiKeyEnv: safeEnvName(e.apiKeyEnv),
    });
    if (out.length >= MAX_ENDPOINTS) break;
  }
  return out;
}

const DEFAULTS = {
  projectDirs: ['C:\\Users\\Zero\\OneDrive\\Desktop\\PROJECTS'],
  editor: 'code',
  terminal: 'cmd',
  theme: 'dark',
  recent: [],
  aiEndpoints: [],
  metricsIntervalMs: 2000,
  activity: [],
};

let filePath = null;
let config = null;

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeActivity(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((e) => e && typeof e === 'object' && typeof e.label === 'string')
    .map((e) => ({
      id: String(e.id || newId()),
      ts: Number.isFinite(e.ts) ? e.ts : Date.now(),
      kind: typeof e.kind === 'string' ? e.kind : 'system',
      label: String(e.label).slice(0, 160),
      detail: typeof e.detail === 'string' ? e.detail.slice(0, 400) : '',
      ok: e.ok !== false,
      output: typeof e.output === 'string' ? e.output.slice(0, 4000) : undefined,
    }))
    .slice(0, MAX_ACTIVITY);
}

function init(userDataDir) {
  filePath = path.join(userDataDir, 'zero-desk.config.json');
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    config = { ...DEFAULTS, ...raw };
  } catch {
    config = JSON.parse(JSON.stringify(DEFAULTS));
  }
  if (!Array.isArray(config.projectDirs)) config.projectDirs = [...DEFAULTS.projectDirs];
  config.projectDirs = [...new Set(config.projectDirs.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim()))].slice(0, 20);
  if (!Array.isArray(config.recent)) config.recent = [];
  config.aiEndpoints = normalizeEndpoints(config.aiEndpoints);
  if (!Number.isFinite(config.metricsIntervalMs)) config.metricsIntervalMs = 2000;
  config.metricsIntervalMs = Math.min(10000, Math.max(1000, Math.round(config.metricsIntervalMs)));
  if (!THEMES.includes(config.theme)) config.theme = 'dark';
  if (!TERMINALS.includes(config.terminal)) config.terminal = 'cmd';
  config.activity = normalizeActivity(config.activity);
  save();
  return config;
}

function save() {
  if (!filePath) return;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.error('[zero-desk] Could not save config:', err.message);
  }
}

function get() {
  return config;
}

function update(patch) {
  if (!patch || typeof patch !== 'object') return config;
  const next = { ...config };
  if (Array.isArray(patch.projectDirs)) {
    next.projectDirs = [...new Set(patch.projectDirs.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim()))].slice(0, 20);
  }
  if (typeof patch.editor === 'string' && patch.editor.trim()) next.editor = patch.editor.trim();
  if (TERMINALS.includes(patch.terminal)) next.terminal = patch.terminal;
  if (THEMES.includes(patch.theme)) next.theme = patch.theme;
  if (Array.isArray(patch.aiEndpoints)) {
    next.aiEndpoints = normalizeEndpoints(patch.aiEndpoints);
  }
  if (Number.isFinite(patch.metricsIntervalMs)) {
    next.metricsIntervalMs = Math.min(10000, Math.max(1000, Math.round(patch.metricsIntervalMs)));
  }
  config = next;
  save();
  return config;
}

function addRecent(projectPath) {
  if (!projectPath) return;
  const recent = [{ path: projectPath, at: Date.now() }, ...config.recent.filter((r) => r.path !== projectPath)].slice(0, 12);
  config.recent = recent;
  save();
}

function addActivity(entry) {
  if (!config) return [];
  const item = entry && typeof entry === 'object' ? entry : {};
  const list = normalizeActivity([
    {
      id: newId(),
      ts: Date.now(),
      kind: typeof item.kind === 'string' ? item.kind : 'system',
      label: String(item.label || 'Action'),
      detail: typeof item.detail === 'string' ? item.detail : '',
      ok: item.ok !== false,
      output: typeof item.output === 'string' ? item.output : undefined,
    },
    ...(config.activity || []),
  ]);
  config.activity = list;
  save();
  return list;
}

function clearActivity() {
  if (!config) return [];
  config.activity = [];
  save();
  return [];
}

module.exports = { init, get, update, addRecent, addActivity, clearActivity, safeHttpUrl, safeEnvName, filePath: () => filePath };
