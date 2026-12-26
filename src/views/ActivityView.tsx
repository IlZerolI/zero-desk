import React, { useMemo, useState } from 'react';
import type { ActivityEntry } from '../types';
import { Panel, Pill, Icon, Empty } from '../components/ui';
import { clock, dateTime, timeAgo } from '../lib/format';

interface Props {
  activity: ActivityEntry[];
  onClear: () => void;
  onOpenPalette: () => void;
}

type Filter = 'all' | 'actions' | 'git' | 'ports' | 'copies' | 'system';

const FILTERS: [Filter, string][] = [
  ['all', 'ALL'],
  ['actions', 'ACTIONS'],
  ['git', 'GIT'],
  ['ports', 'PORTS'],
  ['copies', 'COPIES'],
  ['system', 'SYSTEM'],
];

function iconFor(kind: string): string {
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

function matches(kind: string, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'actions') return kind === 'project' || kind === 'command';
  if (filter === 'git') return kind === 'git';
  if (filter === 'ports') return kind === 'port';
  if (filter === 'copies') return kind === 'copy';
  return kind === 'system' || kind === 'settings';
}

export default function ActivityView({ activity, onClear, onOpenPalette }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<Filter, number> = { all: activity.length, actions: 0, git: 0, ports: 0, copies: 0, system: 0 };
    for (const a of activity) {
      if (matches(a.kind, 'actions')) map.actions += 1;
      else if (matches(a.kind, 'git')) map.git += 1;
      else if (matches(a.kind, 'ports')) map.ports += 1;
      else if (matches(a.kind, 'copies')) map.copies += 1;
      else map.system += 1;
    }
    return map;
  }, [activity]);

  const shown = useMemo(() => activity.filter((a) => matches(a.kind, filter)), [activity, filter]);
  const failed = activity.filter((a) => !a.ok).length;

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1 className="view-title">ACTIVITY</h1>
          <p className="view-desc">
            Every action ZERO DESK ran, with its result. The latest {activity.length} entr{activity.length === 1 ? 'y is' : 'ies are'} kept on this computer.
          </p>
        </div>
        <div className="view-meta">
          {failed > 0 && <Pill tone="bad">{failed} FAILED</Pill>}
          <button className="btn" onClick={onOpenPalette} title="Open the command palette (Ctrl+K)">
            <Icon name="palette" size={14} /> COMMANDS
          </button>
          <button className="btn danger" onClick={onClear} disabled={activity.length === 0}>
            <Icon name="trash" size={14} /> CLEAR
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="seg">
          {FILTERS.map(([id, label]) => (
            <button key={id} className={`seg-btn ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>
              {label} {counts[id]}
            </button>
          ))}
        </div>
      </div>

      <Panel className="col-12" title="HISTORY" subtitle="Newest first" accent="cyan">
        {shown.length === 0 ? (
          <Empty icon="activity" title={activity.length === 0 ? 'Nothing has run yet' : 'No entries in this filter'}>
            {activity.length === 0 ? (
              <>
                Open the command palette with <kbd className="kbd">Ctrl K</kbd> to open a project, run git, launch a script or free a port.
              </>
            ) : (
              <>Pick another filter to see the rest of the history.</>
            )}
          </Empty>
        ) : (
          <ul className="activity-list">
            {shown.map((a) => {
              const open = expanded === a.id;
              return (
                <li key={a.id} className={`activity-row ${a.ok ? '' : 'activity-failed'}`}>
                  <div className="activity-main">
                    <div className="activity-icon">
                      <Icon name={iconFor(a.kind)} size={14} />
                    </div>
                    <div className="activity-text">
                      <div className="activity-label">{a.label}</div>
                      {a.detail && (
                        <div className="activity-detail mono" title={a.detail}>
                          {a.detail}
                        </div>
                      )}
                    </div>
                    <div className="activity-side">
                      <Pill tone={a.ok ? 'ok' : 'bad'}>{a.ok ? 'OK' : 'FAILED'}</Pill>
                      <span className="activity-time mono" title={dateTime(a.ts)}>
                        {clock(a.ts)} · {timeAgo(a.ts)}
                      </span>
                      {a.output && (
                        <button className="link-btn" onClick={() => setExpanded(open ? null : a.id)}>
                          {open ? 'HIDE OUTPUT' : 'OUTPUT'}
                        </button>
                      )}
                    </div>
                  </div>
                  {open && a.output && <pre className="output-pre activity-output">{a.output}</pre>}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
