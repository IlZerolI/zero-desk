import React from 'react';
import type { ActionType, ActivityEntry, AiResult, PortInfo, PortsResult, ProjectScanResult, Snapshot, TabId, ToolsResult } from '../types';
import { Panel, Ring, Pill, Icon, Stat, Empty, TrendChart } from '../components/ui';
import { bytes, portHint, rate, timeAgo, uptime } from '../lib/format';

const STALE_MS = 30 * 24 * 60 * 60 * 1000;

interface Props {
  snapshot: Snapshot | null;
  stale: boolean;
  projects: ProjectScanResult | null;
  ports: PortsResult | null;
  ai: AiResult | null;
  tools: ToolsResult | null;
  activity: ActivityEntry[];
  onOpenTab: (tab: TabId) => void;
  onOpenProject: (path: string) => void;
  onOpenPalette: () => void;
  onAction: (type: ActionType, path: string) => void;
  onCopy: (text: string, label: string) => void;
  onOpenUrl: (url: string) => void;
  onKillPort: (port: PortInfo) => void;
}

interface AttnItem {
  key: string;
  tone: 'bad' | 'warn' | 'info' | 'ok';
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}

function activityIcon(kind: string): string {
  switch (kind) {
    case 'project':
      return 'folder';
    case 'command':
      return 'play';
    case 'git':
      return 'branch';
    case 'port':
      return 'power';
    case 'copy':
      return 'copy';
    default:
      return 'bolt';
  }
}

export default function Overview({
  snapshot,
  stale,
  projects,
  ports,
  ai,
  tools,
  activity,
  onOpenTab,
  onOpenProject,
  onOpenPalette,
  onAction,
  onCopy,
  onOpenUrl,
  onKillPort,
}: Props) {
  const projectList = projects?.projects || [];
  const dirty = projectList.filter((p) => p.git.isRepo && p.git.dirty);

  // ---- Attention list: what needs the user now ----
  const attention: AttnItem[] = [];
  if (projects) {
    if (projects.errors.length) {
      attention.push({
        key: 'proj-err',
        tone: 'bad',
        title: `${projects.errors.length} project director${projects.errors.length === 1 ? 'y has' : 'ies have'} a scan error`,
        detail: projects.errors.map((e) => e.path).join(' · '),
        actionLabel: 'SETTINGS',
        onAction: () => onOpenTab('settings'),
      });
    }
    for (const p of dirty.slice(0, 6)) {
      attention.push({
        key: `dirty-${p.id}`,
        tone: 'warn',
        title: `${p.name} has uncommitted changes`,
        detail: `${p.git.branch || 'detached HEAD'} · ${p.git.changes?.total ?? 0} changed file${(p.git.changes?.total ?? 0) === 1 ? '' : 's'}`,
        actionLabel: 'OPEN',
        onAction: () => onOpenProject(p.path),
      });
    }
    if (dirty.length > 6) {
      attention.push({
        key: 'dirty-more',
        tone: 'warn',
        title: `+${dirty.length - 6} more repositories with uncommitted changes`,
        actionLabel: 'PROJECTS',
        onAction: () => onOpenTab('projects'),
      });
    }
    for (const p of projectList) {
      if (!p.git.isRepo) continue;
      if ((p.git.behind ?? 0) > 0) {
        attention.push({
          key: `behind-${p.id}`,
          tone: 'warn',
          title: `${p.name} is ${p.git.behind} commit${p.git.behind === 1 ? '' : 's'} behind ${p.git.upstream || 'upstream'}`,
          detail: `${p.git.branch || ''} · run git pull in a terminal to update`,
          actionLabel: 'OPEN',
          onAction: () => onOpenProject(p.path),
        });
      }
    }
    for (const p of projectList) {
      if (!p.git.isRepo) continue;
      const staleBranches = (p.git.branches || []).filter((b) => b.lastCommitAt && Date.now() - b.lastCommitAt > STALE_MS);
      if (staleBranches.length) {
        attention.push({
          key: `stale-${p.id}`,
          tone: 'info',
          title: `${p.name} has ${staleBranches.length} stale branch${staleBranches.length === 1 ? '' : 'es'}`,
          detail: `${staleBranches.slice(0, 3).map((b) => b.name).join(', ')}${staleBranches.length > 3 ? '…' : ''} · no commits for 30+ days`,
          actionLabel: 'OPEN',
          onAction: () => onOpenProject(p.path),
        });
      }
    }
  }
  const allPorts = ports && ports.ok ? ports.ports : [];
  const exposed = allPorts.filter((p) => p.exposed);
  if (exposed.length) {
    attention.push({
      key: 'exposed',
      tone: 'warn',
      title: `${exposed.length} listening port${exposed.length === 1 ? '' : 's'} bound to all interfaces`,
      detail: `Reachable from other machines on the network: ${exposed.slice(0, 6).map((p) => p.port).join(', ')}${exposed.length > 6 ? '…' : ''}`,
      actionLabel: 'PORTS',
      onAction: () => onOpenTab('services'),
    });
  }
  const cloudProviders = ai ? ai.providers.filter((p) => p.kind === 'cloud') : [];
  const keysSet = cloudProviders.filter((p) => p.status === 'configured').length;
  if (ai) {
    if (ai.localOnline === 0) {
      attention.push({
        key: 'ai-local',
        tone: 'info',
        title: 'No local AI server is online',
        detail: 'Ollama and LM Studio were not reachable on their default ports',
        actionLabel: 'AI',
        onAction: () => onOpenTab('ai'),
      });
    }
    if (keysSet === 0 && cloudProviders.length > 0) {
      attention.push({
        key: 'ai-keys',
        tone: 'info',
        title: 'No cloud AI provider keys are set',
        detail: `${cloudProviders.length} providers can be enabled with environment variables`,
        actionLabel: 'AI',
        onAction: () => onOpenTab('ai'),
      });
    }
  }
  if (attention.length === 0) {
    attention.push({
      key: 'clear',
      tone: 'ok',
      title: projects ? 'Nothing needs you right now' : 'Loading workspace state',
      detail: projects ? 'Working trees are clean, no stale branches, no exposed ports.' : undefined,
    });
  }

  // ---- Vitals ----
  const sysDisk = snapshot?.disks.find((d) => /^C:/i.test(d.mount)) || snapshot?.disks[0] || null;
  const gpuDev = snapshot?.gpu.devices[0] || null;
  const gpuAvailable = !!snapshot && snapshot.gpu.status !== 'unsupported';

  // ---- Ports ----
  const devFirst = [...allPorts].sort((a, b) => Number(!!portHint(b.port)) - Number(!!portHint(a.port)) || a.port - b.port);
  const shownPorts = devFirst.slice(0, 7);

  // ---- AI / toolchain summary ----
  const aiProviders = ai?.providers || [];
  const localTotal = aiProviders.filter((p) => p.kind === 'local').length;
  const custom = aiProviders.filter((p) => p.kind === 'custom');
  const customOnline = custom.filter((p) => p.status === 'online').length;
  const toolsOk = tools ? tools.tools.filter((t) => t.available).length : null;
  const toolsTotal = tools ? tools.tools.length : null;

  // ---- Recently opened ----
  const recent = (projects?.recent || []).slice(0, 4).map((r) => {
    const p = projects?.projects.find((x) => x.path === r.path);
    return {
      path: r.path,
      at: r.at,
      name: p?.name || r.path.split(/[\\/]/).filter(Boolean).pop() || r.path,
      found: !!p,
      project: p || null,
    };
  });

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1 className="view-title">COMMAND CENTER</h1>
          <p className="view-desc">
            {snapshot
              ? `${snapshot.host.hostname} · ${snapshot.host.os} · up ${uptime(snapshot.uptime)}`
              : 'Connecting to system telemetry…'}
          </p>
        </div>
        <div className="view-meta">
          {snapshot && (
            <>
              <Pill tone={stale ? 'warn' : 'ok'}>{stale ? 'MONITOR STALE' : 'MONITOR LIVE'}</Pill>
              <Pill tone={snapshot.gpu.status === 'ok' ? 'ok' : snapshot.gpu.status === 'partial' ? 'warn' : 'muted'}>
                GPU {snapshot.gpu.status === 'ok' ? 'ONLINE' : snapshot.gpu.status === 'partial' ? 'PARTIAL' : 'UNSUPPORTED'}
              </Pill>
            </>
          )}
          <button className="btn btn-primary" onClick={onOpenPalette} title="Open the command palette (Ctrl+K)">
            <Icon name="palette" size={14} /> COMMANDS <kbd className="kbd kbd-inline">Ctrl K</kbd>
          </button>
        </div>
      </div>

      {/* At a glance */}
      <div className="glance-grid">
        <button className="glance-card" onClick={() => onOpenTab('projects')}>
          <div className="glance-top">
            <span className="glance-label">PROJECTS</span>
            <Icon name="projects" size={15} />
          </div>
          <div className="glance-value">{projects ? projects.total : '—'}</div>
          <div className="glance-sub">{projects ? `${projects.gitCount} Git repos · ${projects.dirtyCount} dirty` : 'Scanning…'}</div>
        </button>
        <button className={`glance-card ${projects && projects.dirtyCount > 0 ? 'glance-warn' : ''}`} onClick={() => onOpenTab('projects')}>
          <div className="glance-top">
            <span className="glance-label">DIRTY TREES</span>
            <Icon name="branch" size={15} />
          </div>
          <div className="glance-value">{projects ? projects.dirtyCount : '—'}</div>
          <div className="glance-sub">{projects ? (projects.dirtyCount ? 'repos with uncommitted work' : 'all clean') : 'Scanning…'}</div>
        </button>
        <button className={`glance-card ${exposed.length ? 'glance-warn' : ''}`} onClick={() => onOpenTab('services')}>
          <div className="glance-top">
            <span className="glance-label">PORTS IN USE</span>
            <Icon name="services" size={15} />
          </div>
          <div className="glance-value">{ports && ports.ok ? allPorts.length : '—'}</div>
          <div className="glance-sub">{ports && ports.ok ? `${exposed.length} on all interfaces` : 'Reading TCP table…'}</div>
        </button>
        <button className={`glance-card ${ai && ai.localOnline > 0 ? 'glance-ok' : ''}`} onClick={() => onOpenTab('ai')}>
          <div className="glance-top">
            <span className="glance-label">AI PROVIDERS</span>
            <Icon name="ai" size={15} />
          </div>
          <div className="glance-value">{ai ? `${ai.localOnline} / ${localTotal}` : '—'}</div>
          <div className="glance-sub">{ai ? `local servers online · ${keysSet} cloud keys set` : 'Probing providers…'}</div>
        </button>
      </div>

      <div className="grid">
        {/* Vitals */}
        <Panel
          className="col-7"
          title="VITALS"
          subtitle="Current readings"
          accent="cyan"
          right={
            <button className="link-btn" onClick={() => onOpenTab('system')}>
              DETAILS <Icon name="external" size={11} />
            </button>
          }
        >
          {!snapshot ? (
            <div className="empty">Waiting for telemetry…</div>
          ) : (
            <div className="vitals">
              <div className="vitals-top">
              <div className="vitals-rings">
                <Ring value={snapshot.cpu.load} label="CPU" color="var(--cyan)" sub={`${snapshot.cpu.cores} threads`} size={100} />
                <Ring value={snapshot.mem.percent} label="MEMORY" color="var(--magenta)" sub={bytes(snapshot.mem.used)} size={100} />
                <Ring
                  value={gpuDev && gpuDev.util != null ? gpuDev.util : null}
                  label="GPU"
                  color="var(--green)"
                  note={gpuAvailable ? 'n/a' : 'N/A'}
                  sub={gpuDev ? (gpuDev.util != null ? gpuDev.name.split(' ').slice(0, 2).join(' ') : gpuAvailable ? 'not reported' : 'telemetry unsupported') : snapshot.gpu.mode === 'init' ? 'detecting GPU' : 'no adapter'}
                  size={100}
                />
                <Ring
                  value={sysDisk ? sysDisk.usePercent : null}
                  label={`DISK ${sysDisk ? sysDisk.mount : ''}`}
                  color="var(--amber)"
                  sub={sysDisk ? `${bytes(sysDisk.available)} free` : 'no volume'}
                  size={100}
                />
              </div>
              <div className="vitals-side">
                <Stat
                  label="NETWORK NOW"
                  value={
                    <span>
                      <span className="c-cyan">▼ {rate(snapshot.net.rx_sec)}</span> <span className="c-magenta">▲ {rate(snapshot.net.tx_sec)}</span>
                    </span>
                  }
                  hint="download / upload"
                />
                <Stat label="PROCESSES" value={snapshot.processes.all ?? '—'} hint={snapshot.processes.running ? `${snapshot.processes.running} running` : undefined} />
                <Stat label="UPTIME" value={uptime(snapshot.uptime)} hint={snapshot.host.user ? `user ${snapshot.host.user}` : undefined} />
              </div>
              </div>
              <div className="vitals-trend">
                <div className="sub-head">PERFORMANCE · LAST {snapshot.history.length} SAMPLE{snapshot.history.length === 1 ? '' : 'S'}</div>
                <TrendChart
                  height={118}
                  series={[
                    { name: 'CPU', color: 'var(--cyan)', values: snapshot.history.map((h) => h.cpu) },
                    { name: 'RAM', color: 'var(--magenta)', values: snapshot.history.map((h) => h.mem) },
                    { name: 'GPU', color: 'var(--green)', values: snapshot.history.map((h) => h.gpu) },
                  ]}
                  fixedMax
                  yMax={100}
                />
              </div>
            </div>
          )}
        </Panel>

        {/* Needs attention */}
        <Panel
          className="col-5"
          title="NEEDS ATTENTION"
          accent={attention.some((a) => a.tone === 'warn' || a.tone === 'bad') ? 'amber' : 'green'}
          right={
            <Pill tone={attention.some((a) => a.tone === 'warn' || a.tone === 'bad') ? 'warn' : 'ok'}>
              {attention.filter((a) => a.tone !== 'ok').length} item{attention.filter((a) => a.tone !== 'ok').length === 1 ? '' : 's'}
            </Pill>
          }
        >
          <ul className="attention">
            {attention.map((a) => (
              <li key={a.key}>
                <button className={`attention-item attention-${a.tone}`} onClick={a.onAction} disabled={!a.onAction}>
                  <span className="attention-dot" />
                  <span className="attention-text">
                    <span className="attention-title">{a.title}</span>
                    {a.detail && <span className="attention-detail">{a.detail}</span>}
                  </span>
                  {a.actionLabel && <span className="attention-action">{a.actionLabel} →</span>}
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        {/* Ports in use */}
        <Panel
          className="col-6"
          title="PORTS IN USE"
          subtitle="Development ports first"
          accent="cyan"
          right={
            <button className="link-btn" onClick={() => onOpenTab('services')}>
              ALL PORTS <Icon name="external" size={11} />
            </button>
          }
        >
          {!ports || !ports.ok ? (
            <div className="empty">Reading TCP table…</div>
          ) : shownPorts.length === 0 ? (
            <Empty icon="services" title="No listening ports">
              Nothing is listening on TCP right now.
            </Empty>
          ) : (
            <ul className="port-list">
              {shownPorts.map((p) => {
                const hint = portHint(p.port);
                const url = `http://127.0.0.1:${p.port}`;
                return (
                  <li key={`${p.address}:${p.port}:${p.pid}`} className="port-row">
                    <span className={`port-num ${hint ? 'port-dev' : ''}`}>{p.port}</span>
                    <span className="port-proc mono">{p.process}</span>
                    <span className="port-hint">{hint || (p.loopback ? '127.0.0.1' : p.exposed ? 'all interfaces' : p.address)}</span>
                    {p.exposed && <Pill tone="warn">EXPOSED</Pill>}
                    <span className="port-actions">
                      <button className="icon-btn" title={`Copy ${url}`} onClick={() => onCopy(url, 'URL')}>
                        <Icon name="copy" size={13} />
                      </button>
                      <button className="icon-btn" title={`Open ${url} in browser`} onClick={() => onOpenUrl(url)}>
                        <Icon name="external" size={13} />
                      </button>
                      <button className="icon-btn danger" title={`Kill ${p.process} (PID ${p.pid})`} onClick={() => onKillPort(p)}>
                        <Icon name="power" size={13} />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Recent activity */}
        <Panel
          className="col-6"
          title="RECENT ACTIVITY"
          subtitle="What ZERO DESK ran"
          accent="magenta"
          right={
            <button className="link-btn" onClick={() => onOpenTab('activity')}>
              OPEN ACTIVITY <Icon name="external" size={11} />
            </button>
          }
        >
          {activity.length === 0 ? (
            <Empty icon="activity" title="Nothing has run yet">
              Press <kbd className="kbd">Ctrl K</kbd> to open a project, run Git, start a script or free a port.
            </Empty>
          ) : (
            <ul className="mini-activity">
              {activity.slice(0, 6).map((a) => (
                <li key={a.id} className="mini-activity-row">
                  <span className="activity-icon">
                    <Icon name={activityIcon(a.kind)} size={13} />
                  </span>
                  <span className="mini-activity-text">
                    <span className="mini-activity-label">{a.label}</span>
                    {a.detail && <span className="mini-activity-detail mono">{a.detail}</span>}
                  </span>
                  <Pill tone={a.ok ? 'ok' : 'bad'}>{a.ok ? 'OK' : 'FAIL'}</Pill>
                  <span className="mono muted mini-activity-time" title={new Date(a.ts).toLocaleString()}>
                    {timeAgo(a.ts)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Projects */}
        <Panel
          className="col-7"
          title="PROJECTS"
          subtitle={`${projectList.length} tracked`}
          accent="amber"
          right={
            <button className="link-btn" onClick={() => onOpenTab('projects')}>
              ALL PROJECTS <Icon name="external" size={11} />
            </button>
          }
        >
          <div className="sub-head">DIRTY NOW</div>
          {!projects ? (
            <div className="empty small">Scanning project directories…</div>
          ) : dirty.length === 0 ? (
            <div className="ok-line">
              <Icon name="check" size={13} /> All working trees are clean.
            </div>
          ) : (
            <ul className="dirty-list">
              {dirty.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <button className="dirty-row" onClick={() => onOpenProject(p.path)} title={`Open ${p.name} details`}>
                    <span className="dirty-name mono">{p.name}</span>
                    <span className="dirty-branch mono muted">
                      <Icon name="branch" size={11} /> {p.git.branch || 'detached'}
                    </span>
                    <span className="dirty-changes mono">{p.git.changes?.total ?? 0} changed</span>
                    <span className="dirty-open">OPEN →</span>
                  </button>
                </li>
              ))}
              {dirty.length > 5 && <li className="source-note">+{dirty.length - 5} more dirty repositories in Projects.</li>}
            </ul>
          )}

          <div className="sub-head mt-16">RECENTLY OPENED</div>
          {recent.length === 0 ? (
            <div className="muted small-note">No recent projects yet. Launch one from Projects.</div>
          ) : (
            <ul className="recent-list flat">
              {recent.map((r) => (
                <li key={r.path}>
                  <button
                    className="recent-open"
                    onClick={() => (r.found ? onOpenProject(r.path) : onAction('explorer', r.path))}
                    title={r.path}
                  >
                    <span className="recent-name">{r.name}</span>
                    <span className="recent-time">{timeAgo(r.at)}</span>
                  </button>
                  {r.found && (
                    <span className="recent-actions">
                      <button className="icon-btn" title="Open in editor" onClick={() => onAction('editor', r.path)}>
                        <Icon name="code" size={13} />
                      </button>
                      <button className="icon-btn" title="Open terminal" onClick={() => onAction('terminal', r.path)}>
                        <Icon name="terminal" size={13} />
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* AI & toolchain */}
        <Panel className="col-5" title="AI & TOOLCHAIN" subtitle="External services and local tools" accent="green">
          <div className="infra-list">
            <button className="infra-row" onClick={() => onOpenTab('ai')}>
              <span className="infra-label">
                <Icon name="ai" size={13} /> LOCAL AI SERVERS
              </span>
              <span className="infra-value">
                {ai ? `${ai.localOnline} / ${localTotal} online` : '…'}
                <Icon name="external" size={12} />
              </span>
            </button>
            <button className="infra-row" onClick={() => onOpenTab('ai')}>
              <span className="infra-label">
                <Icon name="ai" size={13} /> CLOUD AI KEYS
              </span>
              <span className="infra-value">
                {ai ? `${keysSet} / ${cloudProviders.length} set` : '…'}
                <Icon name="external" size={12} />
              </span>
            </button>
            <button className="infra-row" onClick={() => onOpenTab('ai')}>
              <span className="infra-label">
                <Icon name="bolt" size={13} /> CUSTOM ENDPOINTS
              </span>
              <span className="infra-value">
                {ai ? `${customOnline} / ${custom.length} online` : '…'}
                <Icon name="external" size={12} />
              </span>
            </button>
            <button className="infra-row" onClick={() => onOpenTab('services')}>
              <span className="infra-label">
                <Icon name="terminal" size={13} /> TOOLCHAIN
              </span>
              <span className="infra-value">
                {tools && toolsTotal != null ? `${toolsOk} / ${toolsTotal} found` : '…'}
                <Icon name="external" size={12} />
              </span>
            </button>
          </div>
          <div className="source-note">
            Last AI probe {ai ? timeAgo(ai.ts) : 'pending'} · ports refreshed {ports ? timeAgo(ports.ts) : 'pending'}.
          </div>
        </Panel>
      </div>
    </div>
  );
}

