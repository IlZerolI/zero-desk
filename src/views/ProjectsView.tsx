import React, { useMemo, useState } from 'react';
import type { ActionType, Project, ProjectCommand, ProjectScanResult, TabId } from '../types';
import { Panel, Pill, Icon, Empty } from '../components/ui';
import { timeAgo } from '../lib/format';
import ProjectDetail from './ProjectDetail';

interface Props {
  result: ProjectScanResult | null;
  loading: boolean;
  selectedPath: string | null;
  onSelectProject: (path: string | null) => void;
  onRescan: () => Promise<void>;
  onAction: (type: ActionType, path: string, command?: string) => void;
  onRunCommand: (project: Project, cmd: ProjectCommand) => void;
  onRefreshGit: (path: string) => void;
  onOpenTab: (tab: TabId) => void;
  onCopy: (text: string, label: string) => void;
  onGitRun: (root: string, cmd: 'status' | 'diff' | 'log', projectName: string) => void;
}

type Filter = 'all' | 'git' | 'dirty';

export default function ProjectsView({
  result,
  loading,
  selectedPath,
  onSelectProject,
  onRescan,
  onAction,
  onRunCommand,
  onRefreshGit,
  onOpenTab,
  onCopy,
  onGitRun,
}: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [gitBusy, setGitBusy] = useState<string | null>(null);

  const editorName = useMemo(() => {
    if (!result) return 'Editor';
    const active = result.activeEditors.find((e) => e.id === result.configuredEditor);
    return active ? active.name : result.configuredEditor;
  }, [result]);

  const projects = result?.projects || [];
  const selected = selectedPath ? projects.find((p) => p.path === selectedPath) || null : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === 'git' && !p.git.isRepo) return false;
      if (filter === 'dirty' && !(p.git.isRepo && p.git.dirty)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q) ||
        p.stacks.some((s) => s.toLowerCase().includes(q)) ||
        (p.git.isRepo && (p.git.branch || '').toLowerCase().includes(q))
      );
    });
  }, [projects, query, filter]);

  const refreshGit = async (p: Project) => {
    setGitBusy(p.id);
    try {
      await onRefreshGit(p.path);
    } finally {
      setGitBusy(null);
    }
  };

  if (selected) {
    return (
      <ProjectDetail
        key={selected.path}
        project={selected}
        editorName={editorName}
        onBack={() => onSelectProject(null)}
        onAction={onAction}
        onRunCommand={onRunCommand}
        onCopy={onCopy}
        onGitRun={onGitRun}
        onRefresh={onRescan}
      />
    );
  }

  return (
    <div className="view" onClick={() => openMenu && setOpenMenu(null)}>
      <div className="view-head">
        <div>
          <h1 className="view-title">PROJECT LAUNCHER</h1>
          <p className="view-desc">
            {result
              ? `${result.total} project${result.total === 1 ? '' : 's'} found in ${result.roots.length} director${result.roots.length === 1 ? 'y' : 'ies'} · ${result.gitCount} Git repositor${result.gitCount === 1 ? 'y' : 'ies'} · scanned ${timeAgo(result.scannedAt)}`
              : 'Scanning configured project directories…'}
          </p>
        </div>
        <div className="view-meta">
          <button className="btn" onClick={onRescan} disabled={loading}>
            <Icon name="refresh" size={14} className={loading ? 'spin' : ''} /> {loading ? 'SCANNING…' : 'RESCAN'}
          </button>
        </div>
      </div>

      {result && result.errors.length > 0 && (
        <div className="notice notice-warn">
          <Icon name="warn" size={14} />
          <span>
            {result.errors.map((e) => `${e.path}: ${e.message}`).join(' · ')}{' '}
            <button className="link-btn" onClick={() => onOpenTab('settings')}>
              FIX IN SETTINGS
            </button>
          </span>
        </div>
      )}

      {result && result.recent.length > 0 && (
        <div className="recent-strip">
          <span className="strip-label">RECENT</span>
          {result.recent.slice(0, 6).map((r) => {
            const p = projects.find((x) => x.path === r.path);
            return (
              <button
                key={r.path}
                className="recent-chip"
                title={p ? `Open ${p.name} details` : r.path}
                onClick={() => (p ? onSelectProject(p.path) : onAction('explorer', r.path))}
              >
                <Icon name="clock" size={11} />
                {p ? p.name : r.path.split(/[\\/]/).filter(Boolean).pop()}
                <em>{timeAgo(r.at)}</em>
              </button>
            );
          })}
        </div>
      )}

      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={14} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by name, stack, branch or path…" />
          {query && (
            <button className="clear-btn" onClick={() => setQuery('')} title="Clear filter">
              ×
            </button>
          )}
        </div>
        <div className="seg">
          {(
            [
              ['all', `ALL ${projects.length}`],
              ['git', `GIT ${result?.gitCount ?? 0}`],
              ['dirty', `DIRTY ${result?.dirtyCount ?? 0}`],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button key={id} className={`seg-btn ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {!result && loading && <div className="empty">Scanning project directories…</div>}

      {result && projects.length === 0 && (
        <Panel title="NO PROJECTS FOUND">
          <Empty icon="folder" title="No project folders found">
            ZERO DESK found no project folders in the configured directories.
            <div className="mt-8">
              <button className="btn btn-primary" onClick={() => onOpenTab('settings')}>
                <Icon name="settings" size={14} /> OPEN SETTINGS
              </button>
            </div>
          </Empty>
        </Panel>
      )}

      {result && projects.length > 0 && filtered.length === 0 && (
        <Empty icon="search" title="No projects match this filter">
          <div className="mt-8">
            <button
              className="btn"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              CLEAR FILTERS
            </button>
          </div>
        </Empty>
      )}

      <div className="proj-grid">
        {filtered.map((p) => {
          const g = p.git;
          const menuOpen = openMenu === p.id;
          return (
            <article
              className={`proj-card clickable ${g.isRepo && g.dirty ? 'proj-dirty' : ''}`}
              key={p.id}
              onClick={() => onSelectProject(p.path)}
              title="Open project details"
            >
              <div className="proj-top">
                <div className="proj-title-wrap">
                  <h3 className="proj-name" title={p.name}>{p.name}</h3>
                  {p.version && <span className="proj-version">v{p.version}</span>}
                </div>
                <div className="proj-stacks">
                  {p.stacks.slice(0, 3).map((s) => (
                    <span className="chip chip-stack" key={s}>
                      {s}
                    </span>
                  ))}
                  {p.stacks.length > 3 && <span className="chip">+{p.stacks.length - 3}</span>}
                </div>
              </div>

              <div className="proj-path" title={p.path}>
                <Icon name="folder" size={13} />
                <code>{p.path}</code>
                <button
                  className="icon-btn"
                  title="Copy path"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCopy(p.path, 'Path');
                  }}
                >
                  <Icon name="copy" size={13} />
                </button>
              </div>

              {p.description && <p className="proj-desc">{p.description}</p>}

              <div className="proj-git">
                {g.isRepo ? (
                  <>
                    <div className="git-line">
                      <span className="git-branch" title="Current branch">
                        <Icon name="branch" size={13} /> {g.branch || '(unknown)'}
                      </span>
                      {g.upstream && (
                        <span className="git-track mono" title={`Tracking ${g.upstream}`}>
                          → {g.upstream}
                        </span>
                      )}
                      {!!g.ahead && <Pill tone="info">↑{g.ahead}</Pill>}
                      {!!g.behind && <Pill tone="info">↓{g.behind}</Pill>}
                      {g.dirty ? (
                        <Pill tone="warn">
                          {g.changes?.total ?? 0} CHANGE{(g.changes?.total ?? 0) === 1 ? '' : 'S'}
                        </Pill>
                      ) : (
                        <Pill tone="ok">CLEAN</Pill>
                      )}
                      <button
                        className="icon-btn git-refresh"
                        title="Refresh Git status"
                        onClick={(e) => {
                          e.stopPropagation();
                          refreshGit(p);
                        }}
                        disabled={gitBusy === p.id}
                      >
                        <Icon name="refresh" size={12} className={gitBusy === p.id ? 'spin' : ''} />
                      </button>
                    </div>
                    {g.dirty && g.changes && (
                      <div className="git-changes mono">
                        <span>M {g.changes.modified}</span>
                        <span>S {g.changes.staged}</span>
                        <span>? {g.changes.untracked}</span>
                        {g.changes.deleted > 0 && <span>D {g.changes.deleted}</span>}
                      </div>
                    )}
                    {g.lastCommit ? (
                      <div className="git-commit" title={`${g.lastCommit.hash} · ${g.lastCommit.author}`}>
                        <span className="commit-hash">{g.lastCommit.hash}</span>
                        <span className="commit-subject">{g.lastCommit.subject}</span>
                        <span className="commit-when">{g.lastCommit.when}</span>
                      </div>
                    ) : (
                      <div className="git-commit muted">{g.error || 'No commits yet.'}</div>
                    )}
                    {p.gitRootRelative && <div className="git-root-note">Git root: {p.gitRootRelative}</div>}
                  </>
                ) : (
                  <div className="git-none">
                    <Icon name="branch" size={13} /> Not a Git repository
                  </div>
                )}
              </div>

              <div className="proj-actions" onClick={(e) => e.stopPropagation()}>
                <button className="btn btn-primary btn-sm" onClick={() => onAction('editor', p.path)} title={`Open in ${editorName}`}>
                  <Icon name="code" size={13} /> EDITOR
                </button>
                <button className="btn btn-sm" onClick={() => onAction('explorer', p.path)} title="Open folder in File Explorer">
                  <Icon name="folder" size={13} /> FOLDER
                </button>
                <button className="btn btn-sm" onClick={() => onAction('terminal', p.path)} title="Open a terminal in this folder">
                  <Icon name="terminal" size={13} /> TERMINAL
                </button>
                <div className="cmd-menu" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="btn btn-sm btn-accent"
                    disabled={p.commands.length === 0}
                    title={p.commands.length === 0 ? 'No runnable commands detected' : 'Run a development command'}
                    onClick={() => setOpenMenu(menuOpen ? null : p.id)}
                  >
                    <Icon name="play" size={12} /> RUN ▾
                  </button>
                  {menuOpen && (
                    <div className="cmd-drop">
                      <div className="cmd-drop-head">RUN IN NEW TERMINAL</div>
                      {p.commands.map((c) => (
                        <button
                          key={c.command}
                          className="cmd-item"
                          onClick={() => {
                            setOpenMenu(null);
                            onRunCommand(p, c);
                          }}
                        >
                          <span className="cmd-label">{c.label}</span>
                          <code>{c.command}</code>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button className="btn btn-sm btn-ghost push-right" onClick={() => onSelectProject(p.path)}>
                  DETAILS →
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
