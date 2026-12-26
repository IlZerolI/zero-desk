import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ActionType, DiffResult, GitDetail, GitFile, Project, ProjectCommand } from '../types';
import { Panel, Pill, Icon, Empty } from '../components/ui';
import { dateTime, timeAgo } from '../lib/format';

const STALE_MS = 30 * 24 * 60 * 60 * 1000;

interface Props {
  project: Project;
  editorName: string;
  onBack: () => void;
  onAction: (type: ActionType, path: string, command?: string) => void;
  onRunCommand: (project: Project, cmd: ProjectCommand) => void;
  onCopy: (text: string, label: string) => void;
  onGitRun: (root: string, cmd: 'status' | 'diff' | 'log', projectName: string) => void;
  onRefresh: () => Promise<void>;
}

function fileTone(f: GitFile): string {
  if (f.untracked) return 'cyan';
  if (f.code.includes('D')) return 'red';
  if (f.code.includes('A')) return 'green';
  if (f.code.includes('R')) return 'violet';
  return 'amber';
}

function fileCode(f: GitFile): string {
  if (f.untracked) return '??';
  return f.code.trim().replace(/\s+/g, '') || '·';
}

function renderDiff(text: string) {
  const lines = text.split(/\r?\n/);
  const shown = lines.slice(0, 900);
  return shown.map((line, i) => {
    let cls = 'dl';
    if (
      line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff --git') || line.startsWith('index ') ||
      line.startsWith('new file') || line.startsWith('deleted file') || line.startsWith('similarity') || line.startsWith('rename ')
    ) {
      cls = 'dl dl-meta';
    } else if (line.startsWith('@@')) {
      cls = 'dl dl-hunk';
    } else if (line.startsWith('+')) {
      cls = 'dl dl-add';
    } else if (line.startsWith('-')) {
      cls = 'dl dl-del';
    }
    return (
      <div key={i} className={cls}>
        {line || ' '}
      </div>
    );
  });
}

export default function ProjectDetail({
  project,
  editorName,
  onBack,
  onAction,
  onRunCommand,
  onCopy,
  onGitRun,
  onRefresh,
}: Props) {
  const [detail, setDetail] = useState<GitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await window.zero.getProjectDetail(project.path);
      setDetail(d);
      setRev((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Git detail.');
    } finally {
      setLoading(false);
    }
  }, [project.path]);

  useEffect(() => {
    load();
  }, [load]);

  const gitHead = project.git && project.git.isRepo
    ? `${project.git.branch || ''}:${project.git.lastCommit?.hash || ''}:${project.git.dirty ? 1 : 0}:${project.git.changes?.total || 0}`
    : '';
  const firstRun = React.useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (project.git && project.git.isRepo) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gitHead]);

  const files = detail?.files || [];
  const activeFile = useMemo(() => files.find((f) => f.path === activePath) || files[0] || null, [files, activePath]);

  useEffect(() => {
    let cancelled = false;
    if (!activeFile || !detail || !detail.root) {
      setDiff(null);
      setDiffLoading(false);
      return;
    }
    setDiffLoading(true);
    window.zero
      .getProjectDiff(detail.root, activeFile.path, activeFile.untracked)
      .then((r) => {
        if (!cancelled) setDiff(r);
      })
      .catch((err) => {
        if (!cancelled) setDiff({ ok: false, text: '', truncated: false, error: err instanceof Error ? err.message : 'Could not load diff.' });
      })
      .finally(() => {
        if (!cancelled) setDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFile?.path, activeFile?.untracked, detail?.root, rev]);

  const runnable = useMemo<ProjectCommand[]>(() => {
    const seen = new Set<string>();
    const out: ProjectCommand[] = [];
    for (const s of project.scripts || []) {
      const c: ProjectCommand = { label: `npm run ${s.name}`, command: `npm run ${s.name}`, kind: 'npm' };
      if (!seen.has(c.command)) {
        seen.add(c.command);
        out.push(c);
      }
    }
    for (const c of project.commands || []) {
      if (!seen.has(c.command)) {
        seen.add(c.command);
        out.push(c);
      }
    }
    return out;
  }, [project.scripts, project.commands]);

  const refresh = async () => {
    setBusy(true);
    try {
      await onRefresh();
      await load();
    } finally {
      setBusy(false);
    }
  };

  const isRepo = !!detail && detail.isRepo;
  const root = detail?.root || null;
  const branches = detail?.branches || [];
  const commits = detail?.commits || [];
  const changes = detail?.changes;
  const staleCurrent = !!detail?.lastCommitAt && Date.now() - detail.lastCommitAt > STALE_MS;

  return (
    <div className="view detail-view">
      <div className="detail-bar">
        <button className="btn btn-sm" onClick={onBack}>
          <Icon name="back" size={13} /> ALL PROJECTS
        </button>
        <div className="detail-crumbs mono muted">PROJECTS / {project.name.toUpperCase()}</div>
        <button className="btn btn-sm" onClick={refresh} disabled={busy || loading}>
          <Icon name="refresh" size={13} className={busy || loading ? 'spin' : ''} /> REFRESH
        </button>
      </div>

      <div className="view-head detail-head">
        <div className="detail-title-wrap">
          <h1 className="view-title">{project.name}</h1>
          {project.version && <span className="proj-version">v{project.version}</span>}
          <div className="proj-stacks">
            {project.stacks.map((s) => (
              <span className="chip chip-stack" key={s}>
                {s}
              </span>
            ))}
          </div>
        </div>
        <div className="view-meta">
          {isRepo ? (
            <>
              <Pill tone="info">
                <Icon name="branch" size={11} /> {detail?.branch || '(unknown)'}
              </Pill>
              {detail?.dirty ? (
                <Pill tone="warn">
                  {changes?.total ?? 0} CHANGE{(changes?.total ?? 0) === 1 ? '' : 'S'}
                </Pill>
              ) : (
                <Pill tone="ok">CLEAN</Pill>
              )}
            </>
          ) : !loading && !error ? (
            <Pill tone="muted">NOT A GIT REPO</Pill>
          ) : null}
        </div>
      </div>

      <div className="detail-path-row">
        <code className="detail-path" title={project.path}>
          {project.path}
        </code>
        <button className="btn btn-sm" onClick={() => onCopy(project.path, 'Path')}>
          <Icon name="copy" size={12} /> COPY PATH
        </button>
        {project.gitRoot && project.gitRootRelative && <span className="mono muted">Git root: {project.gitRootRelative}</span>}
      </div>
      {project.description && <p className="detail-desc">{project.description}</p>}

      <div className="detail-actions">
        <button className="btn btn-primary" onClick={() => onAction('editor', project.path)} title={`Open in ${editorName}`}>
          <Icon name="code" size={14} /> OPEN IN {editorName.toUpperCase()}
        </button>
        <button className="btn" onClick={() => onAction('explorer', project.path)}>
          <Icon name="folder" size={14} /> OPEN FOLDER
        </button>
        <button className="btn" onClick={() => onAction('terminal', project.path)}>
          <Icon name="terminal" size={14} /> OPEN TERMINAL
        </button>
        {isRepo && root && (
          <>
            <span className="detail-sep" />
            <button className="btn" onClick={() => onGitRun(root, 'status', project.name)}>
              <Icon name="branch" size={14} /> GIT STATUS
            </button>
            <button className="btn" onClick={() => onGitRun(root, 'diff', project.name)}>
              <Icon name="branch" size={14} /> GIT DIFF
            </button>
            <button className="btn" onClick={() => onGitRun(root, 'log', project.name)}>
              <Icon name="branch" size={14} /> GIT LOG
            </button>
          </>
        )}
      </div>

      {loading && !detail && (
        <Panel title="GIT DETAIL">
          <div className="empty">Reading Git repository…</div>
        </Panel>
      )}

      {error && (
        <div className="notice notice-warn">
          <Icon name="warn" size={14} />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && detail && !detail.isRepo && (
        <Panel title="VERSION CONTROL" accent="cyan">
          <Empty icon="branch" title="Not a Git repository">
            {detail.error || 'This folder is not tracked by Git. Launch actions and scripts still work.'}
          </Empty>
        </Panel>
      )}

      {isRepo && detail && (
        <>
          <div className="grid">
            <Panel
              className="col-8"
              title="GIT STATUS"
              subtitle={detail.upstream ? `Tracking ${detail.upstream}` : 'No upstream branch set'}
              accent="amber"
            >
              <div className="git-summary">
                <div className="git-summary-item">
                  <span>BRANCH</span>
                  <b className="c-cyan">
                    <Icon name="branch" size={12} /> {detail.branch || '(unknown)'}
                  </b>
                </div>
                <div className="git-summary-item">
                  <span>AHEAD</span>
                  <b>{detail.ahead ?? 0}</b>
                </div>
                <div className="git-summary-item">
                  <span>BEHIND</span>
                  <b>{detail.behind ?? 0}</b>
                </div>
                <div className="git-summary-item">
                  <span>CHANGES</span>
                  <b>{changes?.total ?? 0}</b>
                </div>
                <div className="git-summary-item">
                  <span>LAST COMMIT</span>
                  <b>{detail.lastCommitAt ? timeAgo(detail.lastCommitAt) : detail.lastCommit?.when || '—'}</b>
                </div>
              </div>
              {changes && changes.total > 0 && (
                <div className="git-changes mono">
                  <span>Modified {changes.modified}</span>
                  <span>Staged {changes.staged}</span>
                  <span>Untracked {changes.untracked}</span>
                  {changes.deleted > 0 && <span>Deleted {changes.deleted}</span>}
                </div>
              )}
              {detail.lastCommit && (
                <div className="detail-commit">
                  <span className="commit-hash">{detail.lastCommit.hash}</span>
                  <span className="detail-commit-subject">{detail.lastCommit.subject}</span>
                  <span className="mono muted">
                    {detail.lastCommit.author} · {detail.lastCommit.when}
                  </span>
                </div>
              )}
              {detail.error && (
                <div className="notice notice-warn mt-8">
                  <Icon name="warn" size={13} />
                  <span>{detail.error}</span>
                </div>
              )}
              {detail.statusError && (
                <div className="notice notice-warn mt-8">
                  <Icon name="warn" size={13} />
                  <span>{detail.statusError}</span>
                </div>
              )}
              {staleCurrent && (
                <div className="notice notice-warn mt-8">
                  <Icon name="clock" size={13} />
                  <span>This branch has no new commit for more than 30 days.</span>
                </div>
              )}
            </Panel>

            <Panel className="col-4" title="BRANCHES" subtitle={`${branches.length} local`} accent="cyan">
              {branches.length === 0 ? (
                <Empty icon="branch" title="No local branches">
                  This repository has no branch that points to a commit yet.
                </Empty>
              ) : (
                <ul className="branch-list">
                  {branches.slice(0, 12).map((b) => {
                    const current = b.name === detail.branch;
                    const stale = !!b.lastCommitAt && Date.now() - b.lastCommitAt > STALE_MS;
                    return (
                      <li key={b.name} className={`branch-row ${current ? 'current' : ''}`}>
                        <div className="branch-main">
                          <span className="branch-name mono">{b.name}</span>
                          {current && <Pill tone="info">CURRENT</Pill>}
                          {stale && <Pill tone="warn">STALE</Pill>}
                        </div>
                        <div className="branch-meta mono muted" title={b.subject}>
                          {b.subject || 'No commit'} · {b.lastCommitAt ? timeAgo(b.lastCommitAt) : '—'}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {branches.length > 12 && <div className="source-note">Showing the 12 most recent branches.</div>}
            </Panel>
          </div>

          <Panel
            title="WORKING TREE"
            subtitle={files.length ? `${files.length} changed or untracked file${files.length === 1 ? '' : 's'}` : 'No local changes'}
            accent="magenta"
          >
            {files.length === 0 ? (
              <Empty icon="check" title="Working tree is clean">
                Nothing modified, staged or untracked.
              </Empty>
            ) : (
              <div className="wt">
                <div className="wt-files">
                  {files.map((f) => (
                    <button
                      key={f.path}
                      className={`wt-file ${activeFile && activeFile.path === f.path ? 'active' : ''}`}
                      onClick={() => setActivePath(f.path)}
                      title={f.shown}
                    >
                      <span className={`wt-code wt-${fileTone(f)}`}>{fileCode(f)}</span>
                      <span className="wt-name mono">{f.shown}</span>
                    </button>
                  ))}
                </div>
                <div className="wt-diff">
                  {!activeFile ? (
                    <Empty icon="file" title="Select a file">
                      Pick a changed file to see its diff.
                    </Empty>
                  ) : (
                    <>
                      <div className="wt-diff-head">
                        <span className="mono wt-diff-file">{activeFile.shown}</span>
                        {activeFile.untracked && <Pill tone="info">UNTRACKED</Pill>}
                        {activeFile.staged && !activeFile.untracked && <Pill tone="ok">STAGED</Pill>}
                        {activeFile.unstaged && <Pill tone="warn">UNSTAGED</Pill>}
                      </div>
                      {diffLoading ? (
                        <div className="empty small">Loading diff…</div>
                      ) : !diff ? null : !diff.ok ? (
                        <div className="notice notice-warn">
                          <Icon name="warn" size={13} />
                          <span>{diff.error || 'Could not load diff.'}</span>
                        </div>
                      ) : (
                        <>
                          {diff.note && <div className="wt-note mono muted">{diff.note}</div>}
                          {diff.text ? (
                            <pre className="diff-pre">{renderDiff(diff.text)}</pre>
                          ) : (
                            !diff.note && (
                              <Empty icon="file" title="No diff to show">
                                This file has no textual changes.
                              </Empty>
                            )
                          )}
                          {diff.truncated && (
                            <div className="source-note">Output was cut at 60,000 characters. Use an editor for the full file.</div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </Panel>
        </>
      )}

      <div className="grid">
        {isRepo && (
          <Panel className="col-7" title="RECENT COMMITS" subtitle="Last 15 commits" accent="cyan">
            {commits.length === 0 ? (
              <Empty icon="branch" title="No commits yet">
                Make the first commit in a terminal to see history here.
              </Empty>
            ) : (
              <div className="table-wrap">
                <table className="table commits-table">
                  <thead>
                    <tr>
                      <th className="w-hash">HASH</th>
                      <th>SUBJECT</th>
                      <th>AUTHOR</th>
                      <th className="num">WHEN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {commits.map((c) => (
                      <tr key={c.hash}>
                        <td className="mono c-amber">{c.hash}</td>
                        <td title={c.subject}>{c.subject}</td>
                        <td className="mono muted">{c.author}</td>
                        <td className="num mono muted" title={c.ts ? dateTime(c.ts) : undefined}>
                          {c.when}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        )}

        <Panel
          className={isRepo ? 'col-5' : 'col-12'}
          title="PACKAGE SCRIPTS & COMMANDS"
          subtitle="Runs in a new terminal after you confirm"
          accent="green"
        >
          {runnable.length === 0 ? (
            <Empty icon="play" title="No runnable scripts">
              No package scripts or known build commands were found for this stack. Open a terminal to run your own commands.
            </Empty>
          ) : (
            <ul className="script-list">
              {runnable.map((c) => (
                <li key={c.command} className="script-row">
                  <div className="script-main">
                    <span className="script-label mono">{c.label}</span>
                    <code>{c.command}</code>
                  </div>
                  <button className="btn btn-sm btn-accent" onClick={() => onRunCommand(project, c)}>
                    <Icon name="play" size={11} /> RUN
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
