// ZERO DESK - project discovery, read-only Git inspection and launch actions
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'target', '__pycache__',
  '.venv', 'venv', 'env', '.next', '.nuxt', '.cache', '.idea', '.vscode', 'bin', 'obj',
  '$RECYCLE.BIN', 'System Volume Information', 'AppData', 'OneDrive',
]);

const STACK_RULES = [
  { id: 'node', label: 'Node.js', files: ['package.json'] },
  { id: 'python', label: 'Python', files: ['pyproject.toml', 'requirements.txt', 'setup.py', 'Pipfile'] },
  { id: 'rust', label: 'Rust', files: ['Cargo.toml'] },
  { id: 'dotnet', label: '.NET', exts: ['.sln', '.csproj', '.fsproj'] },
  { id: 'unreal', label: 'Unreal', exts: ['.uproject'] },
  { id: 'go', label: 'Go', files: ['go.mod'] },
  { id: 'cpp', label: 'C/C++', files: ['CMakeLists.txt', 'Makefile'] },
  { id: 'docker', label: 'Docker', files: ['docker-compose.yml', 'docker-compose.yaml', 'compose.yaml', 'Dockerfile'] },
];

const EDITOR_CANDIDATES = [
  { id: 'code', name: 'Visual Studio Code', bin: 'code' },
  { id: 'cursor', name: 'Cursor', bin: 'cursor' },
  { id: 'windsurf', name: 'Windsurf', bin: 'windsurf' },
  { id: 'code-insiders', name: 'VS Code Insiders', bin: 'code-insiders' },
];

let cache = { at: 0, data: null };
const CACHE_MS = 15000;

function execSafe(file, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 8000, windowsHide: true, maxBuffer: 2 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? err.message : '' });
    });
  });
}

async function which(bin) {
  const comspec = process.env.ComSpec || 'cmd.exe';
  const res = await execSafe(comspec, ['/d', '/c', `where ${bin}`], { timeout: 4000 });
  return res.ok && res.stdout.trim().length > 0;
}

function readDirSafe(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function stacksForEntries(entries) {
  const names = new Set(entries.map((e) => e.name));
  const found = [];
  for (const rule of STACK_RULES) {
    const hitFile = (rule.files || []).some((f) => names.has(f));
    const hitExt = (rule.exts || []).some((ext) => [...names].some((n) => n.toLowerCase().endsWith(ext)));
    if (hitFile || hitExt) found.push(rule);
  }
  return found;
}

// Inspect a candidate project folder. Depth 2 is used to spot nested sub-projects
// (monorepos, dual desktop/web layout) without touching anything.
function inspect(dir) {
  const entries = readDirSafe(dir);
  if (!entries.length) return null;
  const names = entries.map((e) => e.name);
  const stacks = stacksForEntries(entries);
  let gitRoot = names.includes('.git') ? dir : null;
  const markers = [];
  if (names.includes('package.json')) markers.push('package.json');
  if (names.includes('Cargo.toml')) markers.push('Cargo.toml');
  if (names.includes('pyproject.toml') || names.includes('requirements.txt')) markers.push('python');
  if (names.some((n) => /\.(sln|csproj|uproject)$/i.test(n))) markers.push('solution');

  if (stacks.length > 0 || gitRoot) {
    return { dir, stacks: stacks.map((s) => s.label), stackIds: stacks.map((s) => s.id), markers, gitRoot };
  }

  // Depth 2 fallback: look in direct sub-folders for markers / .git.
  const subStacks = new Map();
  let nestedGit = null;
  const subs = entries.filter((e) => e.isDirectory() && !SKIP_DIRS.has(e.name) && !e.name.startsWith('.'));
  for (const sub of subs.slice(0, 16)) {
    const subDir = path.join(dir, sub.name);
    const subEntries = readDirSafe(subDir);
    if (!subEntries.length) continue;
    const subNames = subEntries.map((e) => e.name);
    if (!nestedGit && subNames.includes('.git')) nestedGit = subDir;
    for (const rule of stacksForEntries(subEntries)) subStacks.set(rule.id, rule.label);
  }
  if (subStacks.size === 0 && !nestedGit) return null;
  return {
    dir,
    stacks: [...subStacks.values()],
    stackIds: [...subStacks.keys()],
    markers: [],
    gitRoot: nestedGit,
  };
}

// Fast Git root lookup for one project folder (no full project scan).
// Depth 2 matches the scanner: the folder itself or the first direct sub-folder with .git.
function gitRootFor(dir) {
  if (typeof dir !== 'string' || !dir) return null;
  let stat;
  try { stat = fs.statSync(dir); } catch { return null; }
  if (!stat.isDirectory()) return null;
  const entries = readDirSafe(dir);
  if (entries.some((e) => e.name === '.git')) return dir;
  const subs = entries.filter((e) => e.isDirectory() && !SKIP_DIRS.has(e.name) && !e.name.startsWith('.')).slice(0, 16);
  for (const sub of subs) {
    const subDir = path.join(dir, sub.name);
    if (readDirSafe(subDir).some((e) => e.name === '.git')) return subDir;
  }
  return null;
}

async function git(root, args) {
  return execSafe('git', ['--no-optional-locks', '-C', root, ...args], {
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    timeout: 8000,
  });
}

async function gitInfo(root) {
  if (!root) return { isRepo: false };
  const [branchRes, statusRes, logRes, branchesRes] = await Promise.all([
    git(root, ['rev-parse', '--abbrev-ref', 'HEAD']),
    git(root, ['status', '--porcelain=v1', '-b', '--untracked-files=normal']),
    git(root, ['log', '-1', '--format=%h%x1f%s%x1f%cr%x1f%an%x1f%ct']),
    // for-each-ref uses %xx hex escapes (not the git log %x1f syntax).
    git(root, ['for-each-ref', '--sort=-committerdate', '--format=%(refname:short)%1f%(committerdate:unix)%1f%(subject)', 'refs/heads']),
  ]);

  const info = { isRepo: true, branch: null, detached: false, upstream: null, ahead: 0, behind: 0, dirty: false, changes: { modified: 0, staged: 0, untracked: 0, deleted: 0, total: 0 }, head: null, lastCommit: null, lastCommitAt: null, branches: [], error: null };

  if (branchRes.ok) {
    const b = branchRes.stdout.trim();
    info.branch = b;
    info.detached = b === 'HEAD';
  } else {
    info.error = 'Git repository has no commits or a corrupt HEAD.';
  }

  if (statusRes.ok) {
    const lines = statusRes.stdout.split(/\r?\n/).filter(Boolean);
    let header = '';
    const files = [];
    for (const line of lines) {
      if (line.startsWith('## ')) header = line.slice(3);
      else files.push(line);
    }
    if (header) {
      const noCommits = /^No commits yet on (.+)$/.exec(header);
      if (noCommits) {
        info.branch = noCommits[1];
      } else {
        const track = /^([^.\s]+)(?:\.\.\.(\S+))?(?: \[(.+)\])?/.exec(header);
        if (track) {
          if (!info.branch || info.branch === 'HEAD') info.branch = track[1];
          info.upstream = track[2] || null;
          const ab = track[3] || '';
          const ahead = /ahead (\d+)/.exec(ab);
          const behind = /behind (\d+)/.exec(ab);
          info.ahead = ahead ? Number(ahead[1]) : 0;
          info.behind = behind ? Number(behind[1]) : 0;
          if (/gone/.test(ab)) info.upstream = null;
        }
      }
    }
    for (const line of files) {
      const x = line[0];
      const y = line[1];
      info.changes.total += 1;
      if (x === '?' && y === '?') info.changes.untracked += 1;
      else {
        if (x !== ' ' && x !== '?') info.changes.staged += 1;
        if (y === 'D' || x === 'D') info.changes.deleted += 1;
        else if (y === 'M' || x === 'M' || y === 'R' || x === 'R' || y === 'A' || y === 'T') info.changes.modified += 1;
      }
    }
    info.dirty = info.changes.total > 0;
  } else if (!info.error) {
    info.error = (statusRes.stderr || statusRes.error || 'git status failed').trim().split(/\r?\n/)[0];
  }

  if (logRes.ok && logRes.stdout.trim()) {
    const [hash, subject, when, author, ct] = logRes.stdout.trim().split('\x1f');
    info.lastCommit = { hash, subject, when, author };
    const ts = Number(ct);
    info.lastCommitAt = Number.isFinite(ts) && ts > 0 ? ts * 1000 : null;
  }
  if (branchesRes.ok && branchesRes.stdout.trim()) {
    info.branches = branchesRes.stdout
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 40)
      .map((line) => {
        const [name, unix, subject] = line.split('\x1f');
        const ts = Number(unix);
        return { name: name || '', lastCommitAt: Number.isFinite(ts) && ts > 0 ? ts * 1000 : null, subject: subject || '' };
      })
      .filter((b) => b.name);
  }
  return info;
}

// Script names go into a terminal command, so only plain npm-style names are accepted.
const SCRIPT_NAME_RE = /^[A-Za-z0-9:_.-]+$/;
const SAFE_COMMAND_RE = /^[A-Za-z0-9 .:_\-/@]+$/;

function packageInfo(dir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return {
      description: typeof pkg.description === 'string' ? pkg.description : '',
      version: typeof pkg.version === 'string' ? pkg.version : '',
      scripts: pkg.scripts && typeof pkg.scripts === 'object' && !Array.isArray(pkg.scripts)
        ? Object.keys(pkg.scripts)
            .filter((k) => SCRIPT_NAME_RE.test(k) && k.length <= 60)
            .slice(0, 40)
            .map((k) => ({ name: k, command: `npm run ${k}` }))
        : [],
      packageManager: pkg.packageManager || null,
    };
  } catch {
    return null;
  }
}

function commandsFor(dir, stackIds, pkg) {
  const cmds = [];
  const has = (id) => stackIds.includes(id);
  if (pkg && pkg.scripts.length) {
    for (const s of pkg.scripts) {
      // Only expose common dev-runner scripts to keep the list focused.
      if (/^(dev|start|build|test|lint|serve|preview|electron:dev|tauri|storybook|typecheck)$/i.test(s.name)) {
        cmds.push({ label: `npm run ${s.name}`, command: s.command, kind: 'npm' });
      }
    }
  }
  if (has('rust')) {
    cmds.push({ label: 'cargo check', command: 'cargo check', kind: 'cargo' });
    cmds.push({ label: 'cargo build', command: 'cargo build', kind: 'cargo' });
  }
  if (has('python')) {
    const files = readDirSafe(dir).map((e) => e.name);
    if (files.includes('main.py') || files.includes('app.py')) {
      cmds.push({ label: 'python main.py', command: files.includes('main.py') ? 'python main.py' : 'python app.py', kind: 'python' });
    }
  }
  if (has('go')) cmds.push({ label: 'go run .', command: 'go run .', kind: 'go' });
  if (cmds.length === 0 && has('dotnet')) cmds.push({ label: 'dotnet build', command: 'dotnet build', kind: 'dotnet' });
  return cmds;
}

async function runPool(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, next));
  return results;
}

async function scan(roots, force = false) {
  if (!force && cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;

  const errors = [];
  const candidates = [];
  const seen = new Set();

  for (const root of roots) {
    let stat;
    try {
      stat = fs.statSync(root);
    } catch {
      errors.push({ path: root, message: 'Directory does not exist.' });
      continue;
    }
    if (!stat.isDirectory()) {
      errors.push({ path: root, message: 'Path is not a directory.' });
      continue;
    }

    const rootInspect = inspect(root);
    if (rootInspect && rootInspect.gitRoot === root) {
      // The configured folder is itself a repository.
      if (!seen.has(root)) { seen.add(root); candidates.push({ inspect: rootInspect, root }); }
      continue;
    }

    const entries = readDirSafe(root);
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
      const dir = path.join(root, e.name);
      if (seen.has(dir)) continue;
      const info = inspect(dir);
      if (!info) continue;
      seen.add(dir);
      candidates.push({ inspect: info, root });
    }
  }

  const projects = await runPool(candidates, 5, async ({ inspect: info, root }) => {
    const gitData = info.gitRoot ? await gitInfo(info.gitRoot) : { isRepo: false };
    const pkg = info.stackIds.includes('node') ? packageInfo(info.dir) : null;
    const gitRel = info.gitRoot && info.gitRoot !== info.dir ? path.relative(info.dir, info.gitRoot) : null;
    let name = path.basename(info.dir);
    return {
      id: info.dir.toLowerCase(),
      name,
      path: info.dir,
      rootDir: root,
      stacks: info.stacks,
      stackIds: info.stackIds,
      description: pkg && pkg.description ? pkg.description : '',
      version: pkg && pkg.version ? pkg.version : '',
      gitRoot: info.gitRoot,
      gitRootRelative: gitRel,
      git: gitData,
      scripts: pkg && Array.isArray(pkg.scripts) ? pkg.scripts : [],
      commands: commandsFor(info.dir, info.stackIds, pkg),
    };
  });

  projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  const data = {
    scannedAt: Date.now(),
    roots: [...roots],
    projects,
    errors,
    total: projects.length,
    gitCount: projects.filter((p) => p.git && p.git.isRepo).length,
    dirtyCount: projects.filter((p) => p.git && p.git.dirty).length,
  };
  cache = { at: Date.now(), data };
  return data;
}

async function getEditors() {
  const checks = await Promise.all(
    EDITOR_CANDIDATES.map(async (e) => ({ ...e, available: await which(e.bin) }))
  );
  return checks;
}

function activeEditors(editors) {
  return editors.filter((e) => e.available);
}

function cmdStart(inner) {
  return new Promise((resolve) => {
    const comspec = process.env.ComSpec || 'cmd.exe';
    let settled = false;
    const done = (res) => { if (!settled) { settled = true; resolve(res); } };
    try {
      const child = spawn(comspec, ['/d', '/s', '/c', `"${inner}"`], {
        windowsVerbatimArguments: true,
        detached: true,
        windowsHide: true,
        stdio: 'ignore',
      });
      child.once('error', (err) => done({ ok: false, error: err.message }));
      child.once('spawn', () => { child.unref(); done({ ok: true }); });
    } catch (err) {
      done({ ok: false, error: err.message });
    }
  });
}

async function launch({ type, path: projectPath, command, editor }, config, shell) {
  if (typeof projectPath !== 'string' || !projectPath) return { ok: false, error: 'Missing project path.' };
  if (/["\r\n\t%]/.test(projectPath)) return { ok: false, error: 'Project path contains characters that cannot be passed to a terminal.' };
  let stat;
  try { stat = fs.statSync(projectPath); } catch { return { ok: false, error: 'Project path does not exist.' }; }
  if (!stat.isDirectory()) return { ok: false, error: 'Project path is not a directory.' };

  if (type === 'explorer') {
    const err = await shell.openPath(projectPath);
    return err ? { ok: false, error: err } : { ok: true };
  }

  if (type === 'editor') {
    const editors = await getEditors();
    const wanted = editor || config.editor || 'code';
    const found = editors.find((e) => e.id === wanted);
    if (!found) return { ok: false, error: `Unknown editor: ${wanted}` };
    if (!found.available) return { ok: false, error: `${found.name} is not on PATH. Select another editor in Settings.` };
    const res = await cmdStart(`start "" "${found.bin}" "${projectPath}"`);
    return res.ok ? { ok: true, editor: found.name } : res;
  }

  if (type === 'terminal') {
    const term = config.terminal || 'cmd';
    if (term === 'wt') {
      const res = await cmdStart(`wt -d "${projectPath}"`);
      return res.ok ? { ok: true, terminal: 'Windows Terminal' } : res;
    }
    if (term === 'powershell') {
      const res = await cmdStart(`start "ZERO DESK" /D "${projectPath}" powershell -NoExit`);
      return res.ok ? { ok: true, terminal: 'PowerShell' } : res;
    }
    const res = await cmdStart(`start "ZERO DESK" /D "${projectPath}" cmd /k`);
    return res.ok ? { ok: true, terminal: 'Command Prompt' } : res;
  }

  if (type === 'command') {
    if (typeof command !== 'string' || !command.trim()) return { ok: false, error: 'No command given.' };
    if (command.length > 200) return { ok: false, error: 'Command is too long.' };
    if (/[\r\n]/.test(command)) return { ok: false, error: 'Command must be a single line.' };
    // No shell operators, quotes, expansions or redirection. Commands are plain "tool arg arg" lines.
    if (!SAFE_COMMAND_RE.test(command)) return { ok: false, error: 'Command contains characters that are not allowed.' };
    const res = await cmdStart(`start "ZERO DESK" /D "${projectPath}" cmd /k ${command}`);
    return res.ok ? { ok: true, command } : res;
  }

  return { ok: false, error: `Unknown action: ${type}` };
}

// ---------- Project deep-dive (read-only) ----------
function projectPathSafe(root, rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 1000 || rel.includes('\0')) return null;
  const base = path.resolve(root);
  const abs = path.resolve(base, rel);
  const r = path.relative(base, abs);
  if (r === '' || r.startsWith('..') || path.isAbsolute(r)) return null;
  return abs;
}

function realPathInside(root, file) {
  const realRoot = fs.realpathSync(root);
  const realFile = fs.realpathSync(file);
  const r = path.relative(realRoot, realFile);
  if (r === '' || r.startsWith('..') || path.isAbsolute(r)) return null;
  return realFile;
}

function parseStatusFiles(stdout) {
  const files = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    if (!line || line.startsWith('## ')) continue;
    const x = line[0];
    const y = line[1];
    let rest = line.slice(3).trim();
    if (!rest) continue;
    let shown = rest;
    if (rest.includes(' -> ')) {
      const parts = rest.split(' -> ');
      shown = `${parts[0]} → ${parts[parts.length - 1]}`;
      rest = parts[parts.length - 1];
    }
    rest = rest.replace(/^"|"$/g, '');
    files.push({
      path: rest,
      shown,
      code: `${x}${y}`,
      untracked: x === '?' && y === '?',
      staged: x !== ' ' && x !== '?',
      unstaged: y !== ' ' && y !== '?',
    });
    if (files.length >= 300) break;
  }
  return files;
}

async function gitDetail(root) {
  if (!root) return { isRepo: false, error: 'Not a Git repository.', files: [], commits: [], branches: [] };
  const [info, logRes, statusRes] = await Promise.all([
    gitInfo(root),
    git(root, ['log', '-15', '--format=%h%x1f%s%x1f%cr%x1f%an%x1f%ct']),
    git(root, ['status', '--porcelain=v1', '--untracked-files=all']),
  ]);
  const commits = logRes.ok
    ? logRes.stdout.split(/\r?\n/).filter(Boolean).map((line) => {
        const [hash, subject, when, author, ct] = line.split('\x1f');
        const ts = Number(ct);
        return { hash, subject, when, author, ts: Number.isFinite(ts) && ts > 0 ? ts * 1000 : null };
      })
    : [];
  const files = statusRes.ok ? parseStatusFiles(statusRes.stdout) : [];
  const statusError = statusRes.ok ? null : ((statusRes.stderr || statusRes.error || 'git status failed').trim().split(/\r?\n/)[0] || 'git status failed');
  return { ...info, root, commits, files, statusError };
}

const DIFF_LIMIT = 60000;
const UNTRACKED_LIMIT = 400 * 1024;

async function gitDiff(root, file, untracked) {
  const abs = projectPathSafe(root, file);
  if (!abs) return { ok: false, text: '', truncated: false, error: 'Invalid file path.' };
  if (untracked) {
    try {
      // Resolve symlinks and re-check containment so a link inside the repo cannot read files elsewhere.
      const real = realPathInside(root, abs);
      if (!real) return { ok: false, text: '', truncated: false, error: 'File resolves outside the repository.' };
      const stat = fs.statSync(real);
      if (!stat.isFile()) return { ok: true, text: '', truncated: false, binary: true, error: null, note: 'Not a regular file — contents are not shown.' };
      if (stat.size > UNTRACKED_LIMIT) return { ok: true, text: '', truncated: true, binary: false, error: null, note: `File is ${Math.round(stat.size / 1024)} KB. Preview is limited to 400 KB.` };
      const buf = fs.readFileSync(real);
      if (buf.includes(0)) return { ok: true, text: '', truncated: false, binary: true, error: null, note: 'Untracked binary file. Contents are not shown.' };
      const text = buf.toString('utf8');
      return { ok: true, text: text.slice(0, DIFF_LIMIT), truncated: text.length > DIFF_LIMIT, binary: false, error: null, note: 'Untracked file — showing its contents. It is not part of a Git diff yet.' };
    } catch (err) {
      return { ok: false, text: '', truncated: false, error: err.message };
    }
  }
  let res = await git(root, ['diff', '--no-color', '-U3', '--', file]);
  let staged = false;
  if (res.ok && !res.stdout.trim()) {
    res = await git(root, ['diff', '--cached', '--no-color', '-U3', '--', file]);
    staged = true;
  }
  if (!res.ok) {
    return { ok: false, text: '', truncated: false, error: (res.stderr || res.error || 'git diff failed').trim().split(/\r?\n/)[0] || 'git diff failed' };
  }
  const full = res.stdout;
  const empty = !full.trim();
  return {
    ok: true,
    text: full.slice(0, DIFF_LIMIT),
    truncated: full.length > DIFF_LIMIT,
    error: null,
    binary: empty,
    staged,
    note: empty ? 'No textual diff. The file may be unchanged, binary, or staged as an empty new file.' : (staged ? 'Staged changes (git diff --cached).' : null),
  };
}

const GIT_CMDS = {
  status: ['status', '--short', '-b'],
  diff: ['diff', '--no-color'],
  log: ['log', '--oneline', '--decorate', '-n', '30'],
};

async function gitRun(root, cmd) {
  const args = GIT_CMDS[cmd];
  if (!args) return { ok: false, cmd: String(cmd), text: '', error: 'Unknown Git command. Use status, diff or log.' };
  const res = await git(root, args);
  const text = `${res.stdout}${res.stderr}`.trim();
  const error = res.ok ? null : ((res.stderr || res.error || 'git failed').trim().split(/\r?\n/)[0] || 'git failed');
  return { ok: res.ok, cmd: `git ${args.join(' ')}`, text: text || (res.ok ? '(no output)' : error || 'git failed'), error };
}

module.exports = { scan, gitInfo, gitDetail, gitDiff, gitRun, gitRootFor, launch, getEditors, invalidate: () => { cache = { at: 0, data: null }; } };
