// ZERO DESK - developer services: listening ports, toolchain versions, AI providers
const { exec, execFile } = require('child_process');

function run(file, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 8000, windowsHide: true, maxBuffer: 4 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? err.message : '' });
    });
  });
}

function runShell(command, timeout = 4500) {
  return new Promise((resolve) => {
    exec(command, { timeout, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? err.message : '' });
    });
  });
}

// ---------- Listening ports ----------
async function getPorts() {
  const comspec = process.env.ComSpec || 'cmd.exe';
  const [netRes, taskRes] = await Promise.all([
    run(comspec, ['/d', '/c', 'netstat -ano -p tcp'], { timeout: 8000 }),
    run('tasklist', ['/fo', 'csv', '/nh'], { timeout: 8000 }),
  ]);

  const pidNames = new Map();
  for (const line of taskRes.stdout.split(/\r?\n/)) {
    const m = /^"([^"]+)","(\d+)"/.exec(line.trim());
    if (m) pidNames.set(Number(m[2]), m[1]);
  }

  const seen = new Set();
  const ports = [];
  if (netRes.ok) {
    for (const line of netRes.stdout.split(/\r?\n/)) {
      const m = /^\s*TCP\s+(\S+)\s+(\S+)\s+(\S+)\s+(\d+)\s*$/.exec(line);
      if (!m) continue;
      if (m[3].toUpperCase() !== 'LISTENING') continue;
      const local = m[1];
      const idx = local.lastIndexOf(':');
      if (idx < 0) continue;
      const address = local.slice(0, idx).replace(/^\[|\]$/g, '');
      const port = Number(local.slice(idx + 1));
      const pid = Number(m[4]);
      const key = `${address}|${port}|${pid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      ports.push({
        protocol: 'TCP',
        address,
        port,
        pid,
        process: pidNames.get(pid) || 'unknown',
        exposed: address === '0.0.0.0' || address === '::' || address === '*',
        loopback: address === '127.0.0.1' || address === '::1',
      });
    }
  }
  ports.sort((a, b) => a.port - b.port || a.address.localeCompare(b.address));
  return {
    ok: netRes.ok,
    ports,
    error: netRes.ok ? null : 'Could not read the TCP table (netstat failed).',
    ts: Date.now(),
  };
}

// ---------- Toolchain ----------
const TOOLS = [
  { id: 'node', name: 'Node.js', category: 'Runtime', cmd: 'node --version' },
  { id: 'npm', name: 'npm', category: 'Package manager', cmd: 'npm --version' },
  { id: 'bun', name: 'Bun', category: 'Runtime', cmd: 'bun --version' },
  { id: 'pnpm', name: 'pnpm', category: 'Package manager', cmd: 'pnpm --version' },
  { id: 'yarn', name: 'Yarn', category: 'Package manager', cmd: 'yarn --version' },
  { id: 'python', name: 'Python', category: 'Runtime', cmd: 'python --version' },
  { id: 'pip', name: 'pip', category: 'Package manager', cmd: 'pip --version' },
  { id: 'git', name: 'Git', category: 'Source control', cmd: 'git --version' },
  { id: 'gh', name: 'GitHub CLI', category: 'Source control', cmd: 'gh --version' },
  { id: 'cargo', name: 'Cargo', category: 'Rust', cmd: 'cargo --version' },
  { id: 'rustc', name: 'rustc', category: 'Rust', cmd: 'rustc --version' },
  { id: 'docker', name: 'Docker', category: 'Containers', cmd: 'docker --version' },
  { id: 'code', name: 'VS Code CLI', category: 'Editor', cmd: 'code --version' },
  { id: 'dotnet', name: '.NET', category: 'Runtime', cmd: 'dotnet --version' },
  { id: 'java', name: 'Java', category: 'Runtime', cmd: 'java -version' },
  { id: 'go', name: 'Go', category: 'Runtime', cmd: 'go version' },
  { id: 'ollama', name: 'Ollama', category: 'AI', cmd: 'ollama --version' },
];

async function checkTool(t) {
  const res = await runShell(t.cmd, 4500);
  let version = null;
  if (res.ok || res.stderr.trim() || res.stdout.trim()) {
    const text = `${res.stdout}\n${res.stderr}`.trim();
    if (text && !/not recognized|not found|no such file|could not be loaded|is not recognized/i.test(text)) {
      version = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[0] || null;
      if (version) version = version.slice(0, 80);
    }
  }
  return { id: t.id, name: t.name, category: t.category, available: !!version, version };
}

async function getTools() {
  // Run a few checks at a time so the startup scan does not spawn 17 shells at once.
  const tools = new Array(TOOLS.length);
  let next = 0;
  const worker = async () => {
    while (next < TOOLS.length) {
      const i = next++;
      tools[i] = await checkTool(TOOLS[i]);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { tools, ts: Date.now() };
}

// ---------- AI providers ----------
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
const ENV_PROVIDERS = [
  { id: 'openai', name: 'OpenAI', envVar: 'OPENAI_API_KEY' },
  { id: 'anthropic', name: 'Anthropic', envVar: 'ANTHROPIC_API_KEY' },
  { id: 'gemini', name: 'Google Gemini', envVar: 'GEMINI_API_KEY' },
  { id: 'groq', name: 'Groq', envVar: 'GROQ_API_KEY' },
  { id: 'openrouter', name: 'OpenRouter', envVar: 'OPENROUTER_API_KEY' },
  { id: 'deepseek', name: 'DeepSeek', envVar: 'DEEPSEEK_API_KEY' },
  { id: 'mistral', name: 'Mistral', envVar: 'MISTRAL_API_KEY' },
];

const LOCAL_PROVIDERS = [
  { id: 'ollama', name: 'Ollama', url: 'http://127.0.0.1:11434', modelsPath: '/api/tags', kind: 'ollama' },
  { id: 'lmstudio', name: 'LM Studio', url: 'http://127.0.0.1:1234', modelsPath: '/v1/models', kind: 'openai' },
];

async function fetchModels(url, apiKeyEnv) {
  const headers = { Accept: 'application/json' };
  let keyPresent = false;
  const envName = safeEnvName(apiKeyEnv);
  if (envName && process.env[envName]) {
    headers.Authorization = `Bearer ${process.env[envName]}`;
    keyPresent = true;
  }
  if (!safeHttpUrl(url)) throw new Error('URL must start with http:// or https://');
  // Never follow a redirect to a different host: that could forward the Authorization header.
  const res = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(2500) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  let models = [];
  if (Array.isArray(data?.models)) models = data.models.map((m) => m.name || m.model || String(m));
  else if (Array.isArray(data?.data)) models = data.data.map((m) => m.id || m.name || String(m));
  else if (Array.isArray(data)) models = data.map((m) => (typeof m === 'string' ? m : m.name || m.id || String(m)));
  return { models: models.filter(Boolean).slice(0, 40), total: models.length, keyPresent };
}

async function getAiStatus(config) {
  const localChecks = LOCAL_PROVIDERS.map(async (p) => {
    try {
      const r = await fetchModels(p.url + p.modelsPath);
      return {
        id: p.id, name: p.name, kind: 'local', status: r.total > 0 ? 'online' : 'empty',
        url: p.url, description: 'Local inference server',
        models: r.models, modelCount: r.total,
        detail: r.total > 0 ? `${r.total} model${r.total === 1 ? '' : 's'} available` : 'Server is running but no models are loaded.',
      };
    } catch (err) {
      return {
        id: p.id, name: p.name, kind: 'local', status: 'offline', url: p.url,
        description: 'Local inference server', models: [], modelCount: 0,
        detail: /abort|timeout/i.test(err.name + ' ' + err.message) ? 'Not reachable on this machine.' : `Not reachable (${err.message}).`,
      };
    }
  });

  const cloudChecks = ENV_PROVIDERS.map(async (p) => {
    const value = process.env[p.envVar];
    const configured = typeof value === 'string' && value.trim().length > 0;
    return {
      id: p.id, name: p.name, kind: 'cloud', status: configured ? 'configured' : 'not-configured',
      envVar: p.envVar, models: [], modelCount: 0,
      description: configured ? `API key found in ${p.envVar}` : `Set ${p.envVar} to enable`,
      detail: configured ? 'Environment key detected. ZERO DESK never displays key values.' : 'No key in current environment.',
    };
  });

  const custom = (config.aiEndpoints || []).map(async (ep) => {
    const safeUrl = safeHttpUrl(ep.url);
    const safeEnv = safeEnvName(ep.apiKeyEnv) || null;
    const base = {
      id: `custom:${safeUrl || ep.url}`, name: ep.name, kind: 'custom', url: safeUrl || ep.url, envVar: safeEnv,
      description: 'OpenAI-compatible endpoint', models: [], modelCount: 0,
    };
    if (!safeUrl) return { ...base, status: 'offline', detail: 'Endpoint URL is not valid. Use http:// or https://.' };
    try {
      const r = await fetchModels(safeUrl + '/models', safeEnv || '');
      return { ...base, status: r.total > 0 ? 'online' : 'empty', models: r.models, modelCount: r.total, detail: r.total > 0 ? `${r.total} model${r.total === 1 ? '' : 's'} available` : 'Endpoint answered but returned no models.' };
    } catch (err) {
      return { ...base, status: 'offline', detail: `Not reachable (${err.message}).` };
    }
  });

  const providers = await Promise.all([...localChecks, ...cloudChecks, ...custom]);
  return { providers, ts: Date.now(), localOnline: providers.filter((p) => p.kind !== 'cloud' && p.status === 'online').length };
}

async function probeProvider(payload) {
  // Probe a custom OpenAI-compatible endpoint before saving it.
  const rawUrl = safeHttpUrl(payload?.url);
  if (!rawUrl) return { ok: false, error: 'URL must start with http:// or https://' };
  const requestedEnv = typeof payload?.apiKeyEnv === 'string' ? payload.apiKeyEnv.trim() : '';
  if (requestedEnv && !safeEnvName(requestedEnv)) {
    return { ok: false, error: 'API key env var must be UPPER_SNAKE_CASE and end in _API_KEY, _KEY, _TOKEN or _SECRET.' };
  }
  const apiKeyEnv = safeEnvName(requestedEnv);
  const candidates = [rawUrl + '/models', rawUrl + '/v1/models'];
  let lastErr = 'No models endpoint answered.';
  for (const url of candidates) {
    try {
      const r = await fetchModels(url, apiKeyEnv);
      return { ok: true, url: rawUrl, modelCount: r.total, models: r.models.slice(0, 8), keyPresent: r.keyPresent };
    } catch (err) {
      lastErr = err.message;
    }
  }
  return { ok: false, error: `Not reachable (${lastErr}). Expected GET ${rawUrl}/models or /v1/models.` };
}

// ---------- Kill port owner (only after user confirmation in the UI) ----------
async function killPort(pid) {
  const id = Number(pid);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: 'Invalid PID.' };
  if (id === process.pid) return { ok: false, error: 'Refusing to kill ZERO DESK itself.' };
  const current = await getPorts();
  const owner = current.ports.find((p) => p.pid === id);
  if (!owner) return { ok: false, error: `PID ${id} does not own a listening TCP port any more.` };
  const res = await run('taskkill', ['/PID', String(id), '/T', '/F'], { timeout: 8000 });
  if (!res.ok) {
    const msg = `${res.stderr}\n${res.stdout}`.trim().split(/\r?\n/).filter(Boolean)[0] || res.error || 'taskkill failed';
    return { ok: false, error: msg };
  }
  return { ok: true, killed: `${owner.process} (PID ${id}, port ${owner.port})` };
}

module.exports = { getPorts, getTools, getAiStatus, probeProvider, killPort };
