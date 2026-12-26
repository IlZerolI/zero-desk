import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActionType,
  ActivityEntry,
  AiResult,
  AppConfig,
  PortInfo,
  PortsResult,
  Project,
  ProjectCommand,
  ProjectScanResult,
  Snapshot,
  TabId,
  ToolsResult,
} from './types';
import Overview from './views/Overview';
import SystemView from './views/SystemView';
import ProjectsView from './views/ProjectsView';
import ServicesView from './views/ServicesView';
import AiView from './views/AiView';
import SettingsView from './views/SettingsView';
import ActivityView from './views/ActivityView';
import CommandPalette, { type PaletteCommand } from './components/CommandPalette';
import { ConfirmDialog, OutputModal, type ConfirmSpec, type OutputSpec } from './components/Overlays';
import { Icon } from './components/ui';
import { clock } from './lib/format';

const NAV: { id: TabId; label: string; icon: string }[] = [
  { id: 'overview', label: 'OVERVIEW', icon: 'overview' },
  { id: 'system', label: 'SYSTEM', icon: 'system' },
  { id: 'projects', label: 'PROJECTS', icon: 'projects' },
  { id: 'services', label: 'SERVICES', icon: 'services' },
  { id: 'ai', label: 'AI PROVIDERS', icon: 'ai' },
  { id: 'activity', label: 'ACTIVITY', icon: 'activity' },
  { id: 'settings', label: 'SETTINGS', icon: 'settings' },
];

export default function App() {
  const [tab, setTab] = useState<TabId>('overview');
  const [maximized, setMaximized] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [projects, setProjects] = useState<ProjectScanResult | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [ports, setPorts] = useState<PortsResult | null>(null);
  const [portsLoading, setPortsLoading] = useState(false);
  const [tools, setTools] = useState<ToolsResult | null>(null);
  const [toolsLoading, setToolsLoading] = useState(false);
  const [ai, setAi] = useState<AiResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<OutputSpec | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const contentRef = useRef<HTMLElement | null>(null);
  const toastTimer = useRef<number | null>(null);
  const portsTimer = useRef<number | null>(null);
  const aiTimer = useRef<number | null>(null);
  const projectsTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      const c = await window.zero.getConfig();
      setConfig(c);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load config', 'err');
    }
  }, [showToast]);

  const loadSnapshot = useCallback(async () => {
    try {
      const s = await window.zero.getSnapshot();
      if (s) setSnapshot(s);
    } catch {
      /* ignore */
    }
  }, []);

  const loadProjects = useCallback(
    async (force = false) => {
      setProjectsLoading(true);
      try {
        const r = await window.zero.scanProjects(force);
        setProjects(r);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Project scan failed', 'err');
      } finally {
        setProjectsLoading(false);
      }
    },
    [showToast]
  );

  const loadPorts = useCallback(async () => {
    setPortsLoading(true);
    try {
      const r = await window.zero.getPorts();
      setPorts(r);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Port scan failed', 'err');
    } finally {
      setPortsLoading(false);
    }
  }, [showToast]);

  const loadTools = useCallback(async () => {
    setToolsLoading(true);
    try {
      const r = await window.zero.getTools();
      setTools(r);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Tool scan failed', 'err');
    } finally {
      setToolsLoading(false);
    }
  }, [showToast]);

  const loadAi = useCallback(async () => {
    setAiLoading(true);
    try {
      const r = await window.zero.getAiStatus();
      setAi(r);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI probe failed', 'err');
    } finally {
      setAiLoading(false);
    }
  }, [showToast]);

  const loadActivity = useCallback(async () => {
    try {
      const list = await window.zero.getActivity();
      setActivity(Array.isArray(list) ? list : []);
    } catch {
      /* ignore */
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadConfig();
    loadSnapshot();
    loadProjects(false);
    loadPorts();
    loadTools();
    loadAi();
    loadActivity();
  }, [loadConfig, loadSnapshot, loadProjects, loadPorts, loadTools, loadAi, loadActivity]);

  // Metrics stream
  useEffect(() => {
    const off = window.zero.onMetrics((s) => setSnapshot(s));
    return off;
  }, []);

  // Activity stream
  useEffect(() => {
    const off = window.zero.onActivity((list) => setActivity(Array.isArray(list) ? list : []));
    return off;
  }, []);

  // Clear pending timers on unmount
  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    []
  );

  const openTab = useCallback((t: TabId) => {
    setTab(t);
    setSelectedProject(null);
  }, []);

  const openProject = useCallback((path: string) => {
    setSelectedProject(path);
    setTab('projects');
  }, []);

  // Keyboard shortcuts: Ctrl+K palette, Ctrl+1..7 views, Esc closes the top dialog
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.key === 'Escape') {
        if (running) return;
        if (paletteOpen) {
          setPaletteOpen(false);
          return;
        }
        if (output) {
          setOutput(null);
          return;
        }
        if (confirm) {
          setConfirm(null);
          return;
        }
        return;
      }
      if (e.ctrlKey && !e.altKey && !e.shiftKey && key === 'k') {
        e.preventDefault();
        if (!confirm && !output) setPaletteOpen((v) => !v);
        return;
      }
      if (e.ctrlKey && !e.altKey && !e.shiftKey && /^[1-7]$/.test(e.key)) {
        if (confirm || output || paletteOpen) return;
        const target = NAV[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          openTab(target.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, paletteOpen, output, confirm, openTab]);

  // Start each view at the top
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [tab, selectedProject]);

  // Clock tick
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Polling
  useEffect(() => {
    portsTimer.current = window.setInterval(loadPorts, 10000);
    aiTimer.current = window.setInterval(loadAi, 20000);
    projectsTimer.current = window.setInterval(() => loadProjects(false), 60000);
    return () => {
      if (portsTimer.current) window.clearInterval(portsTimer.current);
      if (aiTimer.current) window.clearInterval(aiTimer.current);
      if (projectsTimer.current) window.clearInterval(projectsTimer.current);
    };
  }, [loadPorts, loadAi, loadProjects]);

  const updateConfig = useCallback(
    async (patch: Partial<AppConfig>) => {
      try {
        const next = await window.zero.updateConfig(patch);
        setConfig(next);
        if (patch.projectDirs) await loadProjects(true);
        if (patch.aiEndpoints) await loadAi();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save settings', 'err');
        throw err;
      }
    },
    [showToast, loadProjects, loadAi]
  );

  const toggleTheme = useCallback(() => {
    const next: 'dark' | 'light' = config?.theme === 'light' ? 'dark' : 'light';
    updateConfig({ theme: next })
      .then(() => showToast(`Theme: ${next}`))
      .catch(() => {});
  }, [config, updateConfig, showToast]);

  const onAction = useCallback(
    async (type: ActionType, path: string, command?: string) => {
      try {
        const res = await window.zero.projectAction({ type, path, command });
        if (res.ok) {
          showToast(
            type === 'editor'
              ? `Opened in ${res.editor || 'editor'}`
              : type === 'explorer'
              ? 'Opened folder'
              : type === 'terminal'
              ? `Opened ${res.terminal || 'terminal'}`
              : 'Command started in a new terminal'
          );
          await loadProjects(type === 'command');
        } else {
          showToast(res.error || 'Action failed', 'err');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Action failed', 'err');
      }
    },
    [showToast, loadProjects]
  );

  const onCopy = useCallback(
    async (text: string, label: string) => {
      try {
        const res = await window.zero.copyText(text, label);
        if (res.ok) showToast(`${label} copied to clipboard`);
        else showToast('Could not copy to clipboard', 'err');
      } catch {
        showToast('Could not copy to clipboard', 'err');
      }
    },
    [showToast]
  );

  const onOpenUrl = useCallback(
    async (url: string) => {
      try {
        const ok = await window.zero.openExternal(url);
        if (!ok) showToast('Could not open URL in browser', 'err');
      } catch {
        showToast('Could not open URL in browser', 'err');
      }
    },
    [showToast]
  );

  const doGitRun = useCallback(async (root: string, cmd: 'status' | 'diff' | 'log', projectName?: string) => {
    try {
      const res = await window.zero.runGit(root, cmd, projectName);
      setOutput({
        title: `git ${cmd}`,
        subtitle: projectName ? `${projectName} · ${res.cmd}` : res.cmd,
        text: res.text || res.error || '(no output)',
        ok: res.ok,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Git command failed', 'err');
    }
  }, [showToast]);

  const askRunCommand = useCallback(
    (project: Project, cmd: ProjectCommand) => {
      setConfirm({
        title: 'RUN DEVELOPMENT COMMAND',
        description: 'This opens a new terminal window in the project folder and runs the command below. Review it before you confirm.',
        details: [
          { label: 'PROJECT', value: project.name },
          { label: 'FOLDER', value: project.path },
          { label: 'LABEL', value: cmd.label },
        ],
        code: cmd.command,
        confirmLabel: 'RUN IN NEW TERMINAL',
        run: async () => {
          const res = await window.zero.projectAction({ type: 'command', path: project.path, command: cmd.command });
          if (res.ok) {
            showToast(`Started: ${cmd.label}`);
            await loadProjects(true);
          } else {
            showToast(res.error || 'Could not start command', 'err');
          }
          return res.ok;
        },
      });
    },
    [showToast, loadProjects]
  );

  const askKillPort = useCallback(
    (p: PortInfo) => {
      setConfirm({
        title: 'KILL PORT OWNER',
        description: `Stop ${p.process} (PID ${p.pid})? This ends the process tree and frees port ${p.port}. Unsaved work in that process can be lost.`,
        details: [
          { label: 'PORT', value: `${p.port} (${p.exposed ? 'all interfaces' : p.address})` },
          { label: 'PROCESS', value: p.process },
          { label: 'PID', value: String(p.pid) },
        ],
        confirmLabel: 'KILL PROCESS',
        danger: true,
        run: async () => {
          const res = await window.zero.killPort(p.pid, p.port);
          if (res.ok) {
            showToast(`Killed ${p.process} (PID ${p.pid})`);
            await loadPorts();
          } else {
            showToast(res.error || 'Could not kill the process', 'err');
          }
          return res.ok;
        },
      });
    },
    [showToast, loadPorts]
  );

  const askClearActivity = useCallback(() => {
    setConfirm({
      title: 'CLEAR ACTIVITY HISTORY',
      description: 'Remove every recorded action from the activity feed. This cannot be undone.',
      confirmLabel: 'CLEAR HISTORY',
      danger: true,
      run: async () => {
        const list = await window.zero.clearActivity();
        setActivity(Array.isArray(list) ? list : []);
        showToast('Activity history cleared');
        return true;
      },
    });
  }, [showToast]);

  const runConfirm = useCallback(async () => {
    if (!confirm) return;
    setRunning(true);
    try {
      const ok = await confirm.run();
      if (ok) setConfirm(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'err');
    } finally {
      setRunning(false);
    }
  }, [confirm, showToast]);

  const refreshGit = useCallback(
    async (projectPath: string) => {
      try {
        const g = await window.zero.refreshGit(projectPath);
        setProjects((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            projects: prev.projects.map((p) => (p.path === projectPath ? { ...p, git: g } : p)),
          };
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Git refresh failed', 'err');
      }
    },
    [showToast]
  );

  const winControl = useCallback(async (action: 'minimize' | 'maximize' | 'close') => {
    try {
      const r = await window.zero.windowControl(action);
      setMaximized(r.maximized);
    } catch {
      /* ignore */
    }
  }, []);

  const badgeFor = (id: TabId): string | null => {
    if (id === 'projects' && projects && projects.dirtyCount > 0) return String(projects.dirtyCount);
    if (id === 'services' && ports && ports.ok) {
      const exposed = ports.ports.filter((p) => p.exposed).length;
      if (exposed > 0) return String(exposed);
    }
    if (id === 'ai' && ai) {
      if (ai.localOnline === 0) return '!';
    }
    return null;
  };

  const theme: 'dark' | 'light' = config?.theme === 'light' ? 'light' : 'dark';
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const intervalMs = config?.metricsIntervalMs ?? 2000;
  const monitorState: 'idle' | 'live' | 'stale' = !snapshot
    ? 'idle'
    : now - snapshot.ts > Math.max(15000, intervalMs * 3)
    ? 'stale'
    : 'live';

  const editorName = useMemo(() => {
    if (!projects) return 'Editor';
    const active = projects.activeEditors.find((e) => e.id === projects.configuredEditor);
    return active ? active.name : projects.configuredEditor;
  }, [projects]);

  const focusProject = useMemo(() => {
    const list = projects?.projects || [];
    if (selectedProject) {
      const p = list.find((x) => x.path === selectedProject);
      if (p) return p;
    }
    for (const r of projects?.recent || []) {
      const p = list.find((x) => x.path === r.path);
      if (p) return p;
    }
    return list.find((x) => x.git.isRepo && x.git.dirty) || null;
  }, [projects, selectedProject]);

  // ---- Command palette commands ----
  const commands = useMemo<PaletteCommand[]>(() => {
    const cmds: PaletteCommand[] = [];
    const add = (c: PaletteCommand) => cmds.push(c);

    NAV.forEach((n, i) =>
      add({
        id: `nav-${n.id}`,
        group: 'GO TO',
        label: `Go to ${n.label === 'AI PROVIDERS' ? 'AI Providers' : n.label.charAt(0) + n.label.slice(1).toLowerCase()}`,
        hint: `Ctrl+${i + 1}`,
        icon: n.icon,
        keywords: n.id,
        run: () => openTab(n.id),
      })
    );

    add({
      id: 'theme',
      group: 'WORKSPACE',
      label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`,
      icon: theme === 'dark' ? 'sun' : 'moon',
      keywords: 'theme appearance color dark light',
      run: toggleTheme,
    });
    add({
      id: 'rescan',
      group: 'WORKSPACE',
      label: 'Rescan projects',
      icon: 'refresh',
      keywords: 'scan refresh folders git',
      run: () => {
        showToast('Rescanning projects…');
        loadProjects(true);
      },
    });
    add({ id: 'refresh-ports', group: 'WORKSPACE', label: 'Refresh listening ports', icon: 'refresh', keywords: 'netstat ports services', run: () => loadPorts() });
    add({ id: 'refresh-ai', group: 'WORKSPACE', label: 'Probe AI providers', icon: 'refresh', keywords: 'ai ollama lm studio keys', run: () => loadAi() });
    add({ id: 'refresh-tools', group: 'WORKSPACE', label: 'Re-check installed tools', icon: 'refresh', keywords: 'toolchain path', run: () => loadTools() });
    add({
      id: 'clear-activity',
      group: 'WORKSPACE',
      label: 'Clear activity history',
      icon: 'trash',
      danger: true,
      keywords: 'history log feed reset',
      run: askClearActivity,
    });

    if (focusProject) {
      const p = focusProject;
      const g = `PROJECT · ${p.name}`;
      add({ id: 'focus-open', group: g, label: `Open project details — ${p.name}`, icon: 'projects', keywords: `${p.path} detail`, run: () => openProject(p.path) });
      add({ id: 'focus-editor', group: g, label: `Open in ${editorName} — ${p.name}`, icon: 'code', keywords: 'editor vscode code open', run: () => onAction('editor', p.path) });
      add({ id: 'focus-folder', group: g, label: `Open folder in File Explorer — ${p.name}`, icon: 'folder', keywords: 'explorer folder open', run: () => onAction('explorer', p.path) });
      add({ id: 'focus-terminal', group: g, label: `Open terminal here — ${p.name}`, icon: 'terminal', keywords: 'terminal shell cmd powershell wt', run: () => onAction('terminal', p.path) });
      add({ id: 'focus-copy', group: g, label: `Copy path — ${p.name}`, icon: 'copy', keywords: 'path clipboard', run: () => onCopy(p.path, 'Path') });
      if (p.git.isRepo && p.gitRoot) {
        const root = p.gitRoot;
        add({ id: 'focus-git-status', group: g, label: `Git status — ${p.name}`, icon: 'branch', keywords: 'git status working tree', run: () => doGitRun(root, 'status', p.name) });
        add({ id: 'focus-git-diff', group: g, label: `Git diff (working tree) — ${p.name}`, icon: 'branch', keywords: 'git diff changes', run: () => doGitRun(root, 'diff', p.name) });
        add({ id: 'focus-git-log', group: g, label: `Git log — ${p.name}`, icon: 'branch', keywords: 'git log commits history', run: () => doGitRun(root, 'log', p.name) });
      }
      const seen = new Set<string>();
      const runnable: ProjectCommand[] = [];
      for (const s of p.scripts || []) {
        const c: ProjectCommand = { label: `npm run ${s.name}`, command: `npm run ${s.name}`, kind: 'npm' };
        if (!seen.has(c.command)) {
          seen.add(c.command);
          runnable.push(c);
        }
      }
      for (const c of p.commands || []) {
        if (!seen.has(c.command)) {
          seen.add(c.command);
          runnable.push(c);
        }
      }
      for (const c of runnable) {
        add({
          id: `focus-run-${c.command}`,
          group: g,
          label: `Run ${c.label} — ${p.name}`,
          hint: c.command,
          icon: 'play',
          keywords: 'run script dev start build test',
          run: () => askRunCommand(p, c),
        });
      }
    }

    for (const p of projects?.projects || []) {
      add({
        id: `open-${p.id}`,
        group: 'OPEN PROJECT',
        label: `Open details — ${p.name}`,
        hint: p.git.isRepo && p.git.branch ? `${p.git.branch}${p.git.dirty ? ' · dirty' : ''}` : p.stacks.slice(0, 2).join(' · '),
        icon: 'projects',
        keywords: `${p.path} ${p.stacks.join(' ')} ${p.git.branch || ''}`,
        run: () => openProject(p.path),
      });
    }

    const seenPorts = new Set<number>();
    for (const pt of (ports?.ports || []).slice(0, 40)) {
      if (seenPorts.has(pt.port)) continue;
      seenPorts.add(pt.port);
      const url = `http://127.0.0.1:${pt.port}`;
      add({
        id: `port-kill-${pt.port}-${pt.pid}`,
        group: 'PORTS',
        label: `Kill process on port ${pt.port} — ${pt.process} (PID ${pt.pid})`,
        hint: pt.exposed ? 'all interfaces' : pt.address,
        icon: 'power',
        danger: true,
        keywords: `kill stop free port ${pt.port} ${pt.process} ${pt.pid}`,
        run: () => askKillPort(pt),
      });
      add({
        id: `port-open-${pt.port}`,
        group: 'PORTS',
        label: `Open ${url} in browser — ${pt.process}`,
        icon: 'external',
        keywords: `open browser url http port ${pt.port} ${pt.process}`,
        run: () => onOpenUrl(url),
      });
      add({
        id: `port-copy-${pt.port}`,
        group: 'PORTS',
        label: `Copy URL ${url} — ${pt.process}`,
        icon: 'copy',
        keywords: `copy url clipboard port ${pt.port} ${pt.process}`,
        run: () => onCopy(url, 'URL'),
      });
    }

    return cmds;
  }, [
    config,
    projects,
    ports,
    theme,
    selectedProject,
    focusProject,
    editorName,
    openTab,
    openProject,
    toggleTheme,
    loadProjects,
    loadPorts,
    loadAi,
    loadTools,
    onAction,
    onCopy,
    onOpenUrl,
    askRunCommand,
    askKillPort,
    askClearActivity,
    doGitRun,
    showToast,
  ]);

  return (
    <div className="app">
      {/* Titlebar */}
      <header className="titlebar">
        <div className="titlebar-drag" />
        <div className="brand">
          <span className="brand-mark" />
          <span className="brand-name">ZERO DESK</span>
          <span className="brand-sub">DEVELOPER COMMAND CENTER</span>
        </div>
        <div className="titlebar-center">
          <button className="cmd-trigger" onClick={() => setPaletteOpen(true)} title="Open the command palette (Ctrl+K)">
            <Icon name="search" size={13} />
            <span className="cmd-trigger-text">COMMANDS · PROJECTS · PORTS · ACTIONS</span>
            <kbd className="kbd">Ctrl K</kbd>
          </button>
        </div>
        <div className="titlebar-right">
          <span className="mono muted titlebar-clock">
            {clock(now)}
            {snapshot ? ` · ${snapshot.host.hostname.toUpperCase()}` : ''}
          </span>
          <button className="icon-btn" title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={toggleTheme}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={13} />
          </button>
          <div className="win-controls">
            <button className="icon-btn" title="Minimize" onClick={() => winControl('minimize')}>
              <Icon name="minimize" size={12} />
            </button>
            <button className="icon-btn" title={maximized ? 'Restore' : 'Maximize'} onClick={() => winControl('maximize')}>
              <Icon name="maximize" size={12} />
            </button>
            <button className="icon-btn danger" title="Close" onClick={() => winControl('close')}>
              <Icon name="close" size={12} />
            </button>
          </div>
        </div>
      </header>

      <div className="shell">
        {/* Sidebar */}
        <aside className="sidebar">
          <nav className="nav">
            {NAV.map((n, i) => {
              const badge = badgeFor(n.id);
              return (
                <button
                  key={n.id}
                  className={`nav-item ${tab === n.id ? 'active' : ''} ${badge ? 'has-badge' : ''}`}
                  title={`${n.label} (Ctrl+${i + 1})`}
                  onClick={() => openTab(n.id)}
                >
                  <Icon name={n.icon} size={16} />
                  <span className="nav-label">{n.label}</span>
                  {badge ? <span className="nav-badge">{badge}</span> : <span className="nav-key">^{i + 1}</span>}
                </button>
              );
            })}
          </nav>
          <div className="sidebar-foot">
            <div className={`live-row ${monitorState === 'live' ? '' : monitorState}`}>
              <span className="live-dot" />
              <span className="mono">
                {monitorState === 'live' ? 'MONITOR LIVE' : monitorState === 'stale' ? 'MONITOR STALE' : 'CONNECTING'}
              </span>
            </div>
            <div className="sidebar-meta mono muted">
              {snapshot ? `${snapshot.cpu.cores} threads · ${snapshot.mem.percent != null ? snapshot.mem.percent.toFixed(0) : '—'}% RAM` : 'connecting…'}
            </div>
          </div>
        </aside>

        {/* Content */}
        <main className="content" ref={contentRef}>
          {tab === 'overview' && (
            <Overview
              snapshot={snapshot}
              stale={monitorState === 'stale'}
              projects={projects}
              ports={ports}
              ai={ai}
              tools={tools}
              activity={activity}
              onOpenTab={openTab}
              onOpenProject={openProject}
              onOpenPalette={() => setPaletteOpen(true)}
              onAction={onAction}
              onCopy={onCopy}
              onOpenUrl={onOpenUrl}
              onKillPort={askKillPort}
            />
          )}
          {tab === 'system' && <SystemView snapshot={snapshot} intervalMs={intervalMs} stale={monitorState === 'stale'} />}
          {tab === 'projects' && (
            <ProjectsView
              result={projects}
              loading={projectsLoading}
              selectedPath={selectedProject}
              onSelectProject={setSelectedProject}
              onRescan={() => loadProjects(true)}
              onAction={onAction}
              onRunCommand={askRunCommand}
              onRefreshGit={refreshGit}
              onOpenTab={openTab}
              onCopy={onCopy}
              onGitRun={doGitRun}
            />
          )}
          {tab === 'services' && (
            <ServicesView
              ports={ports}
              portsLoading={portsLoading}
              tools={tools}
              toolsLoading={toolsLoading}
              onRefreshPorts={loadPorts}
              onRefreshTools={loadTools}
              onKillPort={askKillPort}
              onCopy={onCopy}
              onOpenUrl={onOpenUrl}
            />
          )}
          {tab === 'ai' && <AiView ai={ai} loading={aiLoading} onRefresh={loadAi} onOpenTab={openTab} onCopy={onCopy} onOpenUrl={onOpenUrl} />}
          {tab === 'activity' && <ActivityView activity={activity} onClear={askClearActivity} onOpenPalette={() => setPaletteOpen(true)} />}
          {tab === 'settings' && (
            <SettingsView
              config={config}
              projects={projects}
              onUpdate={updateConfig}
              onRescan={() => {
                loadProjects(true);
              }}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Command palette */}
      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}

      {/* Confirmation dialog (commands, kill, clear) */}
      {confirm && <ConfirmDialog spec={confirm} running={running} onCancel={() => !running && setConfirm(null)} onConfirm={runConfirm} />}

      {/* Git output */}
      {output && <OutputModal out={output} onClose={() => setOutput(null)} onCopy={onCopy} />}

      {/* Toast */}
      {toast && <div className={`toast toast-${toast.tone}`}>{toast.text}</div>}
    </div>
  );
}
