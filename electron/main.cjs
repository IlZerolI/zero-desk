// ZERO DESK - Electron main process
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, clipboard } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const store = require('./store.cjs');
const monitor = require('./monitor.cjs');
const projects = require('./projects.cjs');
const services = require('./services.cjs');

let win = null;
const isDev = !!process.env.VITE_DEV_SERVER_URL;
const APP_ENTRY = path.join(__dirname, '..', 'dist', 'index.html');
const APP_URL = pathToFileURL(APP_ENTRY).href;

// Only the packaged app page (or the Vite dev server) may be loaded in a window.
function isAllowedAppUrl(raw) {
  if (typeof raw !== 'string' || !raw) return false;
  if (isDev) return raw.startsWith(process.env.VITE_DEV_SERVER_URL);
  return raw.split('#')[0].split('?')[0].toLowerCase() === APP_URL.toLowerCase();
}

// One guard for every web contents: no popups, no in-app navigation away from the app, no webviews.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!isAllowedAppUrl(url)) event.preventDefault();
  });
  contents.on('will-frame-navigate', (event) => {
    if (!isAllowedAppUrl(event.url)) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });
}

app.setAppUserModelId('com.zero.zerodesk');

function createWindow() {
  win = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1120,
    minHeight: 700,
    show: false,
    frame: false,
    backgroundColor: '#05070c',
    title: 'ZERO DESK',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
  });

  // The renderer needs no browser permissions (camera, mic, notifications, geolocation, …).
  try {
    win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    win.webContents.session.setPermissionCheckHandler(() => false);
  } catch {
    /* older Electron: permission handlers are optional */
  }

  Menu.setApplicationMenu(null);

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('maximize', () => sendWindowState());
  win.on('unmaximize', () => sendWindowState());
  win.on('closed', () => { win = null; });

  // F12 toggles dev tools for diagnostics.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') {
      win.webContents.toggleDevTools();
      e.preventDefault();
    }
  });

  if (isDev) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(APP_ENTRY);
}

function sendWindowState() {
  if (win && !win.isDestroyed()) win.webContents.send('window:state', { maximized: win.isMaximized() });
}

function pushActivity(list) {
  if (win && !win.isDestroyed()) win.webContents.send('activity:changed', list);
}

function logActivity(kind, label, detail, ok, output) {
  const list = store.addActivity({
    kind,
    label: String(label || 'Action').slice(0, 160),
    detail: String(detail || '').slice(0, 400),
    ok: !!ok,
    output: typeof output === 'string' ? output.slice(0, 4000) : undefined,
  });
  pushActivity(list);
  return list;
}

// Fast validation for diff / git-run requests: the root must be a real Git repository
// folder that sits inside a configured project directory. No full project scan is needed.
async function findProjectByRoot(root) {
  if (typeof root !== 'string' || !root) return null;
  if (!projectPathAllowed(root)) return null;
  try {
    const abs = path.resolve(root);
    if (!fs.statSync(abs).isDirectory()) return null;
    if (!fs.existsSync(path.join(abs, '.git'))) return null;
    return { gitRoot: abs, name: path.basename(abs) };
  } catch {
    return null;
  }
}

// A path is allowed only when it sits inside a configured project directory.
function isInsideDir(root, target) {
  try {
    const rel = path.relative(path.resolve(root), path.resolve(target));
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  } catch {
    return false;
  }
}

function projectPathAllowed(projectPath) {
  if (typeof projectPath !== 'string' || !projectPath) return false;
  if (/["\r\n\t]/.test(projectPath)) return false;
  const dirs = store.get().projectDirs || [];
  return dirs.some((root) => isInsideDir(root, projectPath));
}

function registerIpc() {
  // ---- Window ----
  ipcMain.handle('window:control', (_e, action) => {
    if (!win || win.isDestroyed()) return { maximized: false };
    if (action === 'minimize') { win.minimize(); return { maximized: win.isMaximized() }; }
    if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize(); else win.maximize();
      return { maximized: win.isMaximized() };
    }
    if (action === 'close') { win.close(); return { maximized: false }; }
    return { maximized: win.isMaximized() };
  });

  // ---- Config ----
  ipcMain.handle('config:get', () => store.get());
  ipcMain.handle('config:update', (_e, patch) => {
    const before = store.get();
    const next = store.update(patch);
    if (JSON.stringify(before.projectDirs) !== JSON.stringify(next.projectDirs)) projects.invalidate();
    if (JSON.stringify(before.metricsIntervalMs) !== JSON.stringify(next.metricsIntervalMs)) {
      monitor.start(next.metricsIntervalMs);
    }
    return next;
  });
  ipcMain.handle('dialog:pickFolder', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: 'Select a project directory',
      properties: ['openDirectory'],
      defaultPath: store.get().projectDirs[0] || undefined,
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  // ---- Monitor ----
  ipcMain.handle('metrics:get', async () => {
    if (monitor.getLast()) return monitor.getLast();
    return monitor.sample();
  });

  // ---- Projects ----
  ipcMain.handle('projects:scan', async (_e, force) => {
    const config = store.get();
    const data = await projects.scan(config.projectDirs, force);
    const editors = await projects.getEditors();
    return {
      ...data,
      editors,
      activeEditors: editors.filter((e) => e.available),
      recent: config.recent,
      configuredEditor: config.editor,
    };
  });
  ipcMain.handle('projects:git', async (_e, projectPath) => {
    if (!projectPathAllowed(projectPath)) return { isRepo: false };
    const root = projects.gitRootFor(path.resolve(projectPath));
    if (!root) return { isRepo: false };
    return projects.gitInfo(root);
  });
  ipcMain.handle('projects:action', async (_e, payload) => {
    const p = payload && typeof payload === 'object' ? payload : {};
    if (!projectPathAllowed(p.path)) {
      return { ok: false, error: 'This folder is not inside a configured project directory.' };
    }
    const res = await projects.launch(p, store.get(), shell);
    const name = typeof p.path === 'string' ? path.basename(p.path) : '';
    const labelMap = { editor: 'Opened in editor', explorer: 'Opened folder', terminal: 'Opened terminal', command: 'Ran dev command' };
    const label = p.type === 'command'
      ? `Ran "${String(p.command || '').slice(0, 80)}"`
      : (labelMap[p.type] || 'Project action');
    const detail = res.ok
      ? (p.type === 'command' ? `${name} · ${p.path || ''}` : (p.path || ''))
      : (res.error || 'Action failed');
    logActivity(p.type === 'command' ? 'command' : 'project', `${label}${name ? ` — ${name}` : ''}`, detail, !!res.ok);
    if (res.ok) {
      if (typeof p.path === 'string' && p.path) store.addRecent(p.path);
      if (p.type === 'command') projects.invalidate();
    }
    return res;
  });
  ipcMain.handle('projects:detail', async (_e, projectPath) => {
    if (typeof projectPath !== 'string' || !projectPath) {
      return { isRepo: false, error: 'Missing project path.', files: [], commits: [], branches: [] };
    }
    if (!projectPathAllowed(projectPath)) {
      return { isRepo: false, error: 'This folder is not inside a configured project directory.', files: [], commits: [], branches: [] };
    }
    const root = projects.gitRootFor(path.resolve(projectPath));
    if (!root) return { isRepo: false, error: null, files: [], commits: [], branches: [] };
    return projects.gitDetail(root);
  });
  ipcMain.handle('projects:diff', async (_e, payload) => {
    const p = payload && typeof payload === 'object' ? payload : {};
    const proj = await findProjectByRoot(p.root);
    if (!proj || !proj.gitRoot) return { ok: false, text: '', truncated: false, error: 'Repository is not in the current project scan.' };
    return projects.gitDiff(proj.gitRoot, String(p.file || ''), !!p.untracked);
  });
  ipcMain.handle('git:run', async (_e, payload) => {
    const p = payload && typeof payload === 'object' ? payload : {};
    const proj = await findProjectByRoot(p.root);
    if (!proj || !proj.gitRoot) return { ok: false, cmd: String(p.cmd || ''), text: '', error: 'Repository is not in the current project scan.' };
    const cmd = String(p.cmd || '');
    const res = await projects.gitRun(proj.gitRoot, cmd);
    const firstLine = String(res.text || '').split(/\r?\n/).find((l) => l.trim()) || 'Done';
    logActivity('git', `git ${cmd} — ${proj.name}`, res.ok ? firstLine.slice(0, 120) : (res.error || 'Git command failed'), res.ok, res.text.slice(0, 4000));
    return res;
  });

  // ---- Services ----
  ipcMain.handle('services:ports', () => services.getPorts());
  ipcMain.handle('services:tools', () => services.getTools());
  ipcMain.handle('services:ai', () => services.getAiStatus(store.get()));
  ipcMain.handle('services:ai:probe', (_e, payload) => services.probeProvider(payload));
  ipcMain.handle('services:killPort', async (_e, payload) => {
    const p = payload && typeof payload === 'object' ? payload : {};
    const pid = Number(p.pid);
    const port = Number.isFinite(Number(p.port)) ? Number(p.port) : null;
    const res = await services.killPort(pid);
    const pidLabel = Number.isInteger(pid) ? pid : String(p.pid);
    logActivity('port', `Killed PID ${pidLabel}${port ? ` on port ${port}` : ''}`, res.ok ? (res.killed || 'Process terminated') : (res.error || 'Kill failed'), !!res.ok);
    return res;
  });

  // ---- Activity ----
  ipcMain.handle('activity:list', () => store.get().activity || []);
  ipcMain.handle('activity:add', (_e, entry) => {
    if (!entry || typeof entry !== 'object') return store.get().activity || [];
    const kinds = ['project', 'command', 'git', 'port', 'copy', 'system', 'settings'];
    return logActivity(
      kinds.includes(entry.kind) ? entry.kind : 'system',
      String(entry.label || 'Action').slice(0, 160),
      String(entry.detail || '').slice(0, 400),
      entry.ok !== false,
      typeof entry.output === 'string' ? entry.output.slice(0, 4000) : undefined
    );
  });
  ipcMain.handle('activity:clear', () => {
    const list = store.clearActivity();
    pushActivity(list);
    return list;
  });

  // ---- Clipboard / Shell ----
  ipcMain.handle('clipboard:write', (_e, payload) => {
    const text = payload && typeof payload.text === 'string' ? payload.text : '';
    const label = payload && typeof payload.label === 'string' && payload.label ? payload.label : 'text';
    if (!text) return { ok: false };
    clipboard.writeText(text.slice(0, 8000));
    logActivity('copy', `Copied ${label}`, text.slice(0, 160), true);
    return { ok: true };
  });
  ipcMain.handle('shell:external', async (_e, url) => {
    if (typeof url !== 'string' || url.length > 2000 || /[\s"'<>\\^`{|}]/.test(url) || !/^https?:\/\//i.test(url)) return false;
    try {
      await shell.openExternal(url);
      logActivity('system', 'Opened URL in browser', url.slice(0, 200), true);
      return true;
    } catch {
      return false;
    }
  });
}

app.whenReady().then(async () => {
  store.init(app.getPath('userData'));
  registerIpc();
  createWindow();

  monitor.onSample = (snapshot) => {
    if (win && !win.isDestroyed()) win.webContents.send('metrics:tick', snapshot);
  };
  try {
    await monitor.init();
  } catch (err) {
    console.error('[zero-desk] monitor init failed:', err.message);
  }
  monitor.start(store.get().metricsIntervalMs || 2000);
});

app.on('window-all-closed', () => {
  monitor.stop();
  if (process.platform !== 'darwin') app.quit();
});
