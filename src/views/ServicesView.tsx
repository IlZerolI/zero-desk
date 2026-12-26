import React, { useMemo, useState } from 'react';
import type { PortInfo, PortsResult, ToolsResult } from '../types';
import { Panel, Pill, Icon, Empty } from '../components/ui';
import { portHint, timeAgo } from '../lib/format';

interface Props {
  ports: PortsResult | null;
  portsLoading: boolean;
  tools: ToolsResult | null;
  toolsLoading: boolean;
  onRefreshPorts: () => void;
  onRefreshTools: () => void;
  onKillPort: (port: PortInfo) => void;
  onCopy: (text: string, label: string) => void;
  onOpenUrl: (url: string) => void;
}

export default function ServicesView({
  ports,
  portsLoading,
  tools,
  toolsLoading,
  onRefreshPorts,
  onRefreshTools,
  onKillPort,
  onCopy,
  onOpenUrl,
}: Props) {
  const [devOnly, setDevOnly] = useState(false);
  const allPorts = ports?.ports || [];
  const shown = useMemo(() => (devOnly ? allPorts.filter((p) => portHint(p.port)) : allPorts), [allPorts, devOnly]);
  const devPorts = allPorts.filter((p) => portHint(p.port));
  const exposed = allPorts.filter((p) => p.exposed);

  const toolsAvailable = tools ? tools.tools.filter((t) => t.available).length : 0;

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1 className="view-title">SERVICES &amp; PORTS</h1>
          <p className="view-desc">
            Local servers listening on this machine, plus the toolchain installed on PATH. Copy a URL, open it in the browser, or kill the process that owns a port after you confirm.
          </p>
        </div>
        <div className="view-meta">
          {ports && (
            <Pill tone={exposed.length ? 'warn' : 'ok'}>
              {allPorts.length} LISTENING · {exposed.length} EXPOSED
            </Pill>
          )}
        </div>
      </div>

      <div className="grid">
        <Panel
          className="col-7"
          title="LISTENING PORTS"
          subtitle="TCP sockets in LISTEN state"
          accent="cyan"
          right={
            <>
              <button
                className={`seg-btn ${devOnly ? 'active' : ''}`}
                onClick={() => setDevOnly((v) => !v)}
                title="Show only known development and database ports"
              >
                DEV PORTS {devPorts.length}
              </button>
              <button className="icon-btn" title="Refresh ports" onClick={onRefreshPorts} disabled={portsLoading}>
                <Icon name="refresh" size={14} className={portsLoading ? 'spin' : ''} />
              </button>
            </>
          }
        >
          {ports && !ports.ok && (
            <div className="notice notice-warn">
              <Icon name="warn" size={14} />
              <span>{ports.error}</span>
            </div>
          )}
          {!ports ? (
            <div className="empty">Reading TCP table…</div>
          ) : shown.length === 0 ? (
            <Empty icon="services" title={devOnly ? 'No development ports are listening' : 'No TCP sockets are listening'}>
              {devOnly ? 'Turn off DEV PORTS to see every listening socket.' : 'Start a server and refresh to see it here.'}
            </Empty>
          ) : (
            <div className="table-wrap">
              <table className="table ports-table">
                <thead>
                  <tr>
                    <th className="w-port">PORT</th>
                    <th>PROCESS</th>
                    <th>BOUND TO</th>
                    <th>SERVICE</th>
                    <th className="num">PID</th>
                    <th className="w-actions">ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => {
                    const hint = portHint(p.port);
                    const url = `http://127.0.0.1:${p.port}`;
                    return (
                      <tr key={`${p.address}:${p.port}:${p.pid}`}>
                        <td>
                          <span className={`port-num ${hint ? 'port-dev' : ''}`}>{p.port}</span>
                        </td>
                        <td className="proc-name">{p.process}</td>
                        <td>
                          {p.exposed ? (
                            <Pill tone="warn">ALL INTERFACES</Pill>
                          ) : p.loopback ? (
                            <span className="mono muted">127.0.0.1</span>
                          ) : (
                            <span className="mono muted">{p.address}</span>
                          )}
                        </td>
                        <td>{hint ? <span className="hint-text">{hint}</span> : <span className="muted">—</span>}</td>
                        <td className="num mono muted">{p.pid}</td>
                        <td>
                          <div className="row-actions">
                            <button className="icon-btn" title={`Copy ${url}`} onClick={() => onCopy(url, 'URL')}>
                              <Icon name="copy" size={13} />
                            </button>
                            <button className="icon-btn" title={`Open ${url} in browser`} onClick={() => onOpenUrl(url)}>
                              <Icon name="external" size={13} />
                            </button>
                            <button className="icon-btn danger" title={`Kill ${p.process} (PID ${p.pid})`} onClick={() => onKillPort(p)}>
                              <Icon name="power" size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {ports && (
            <div className="source-note">
              Updated {timeAgo(ports.ts)} · “All interfaces” means the service is reachable from other machines on the network. Killing a process asks for confirmation first.
            </div>
          )}
        </Panel>

        <Panel
          className="col-5"
          title="TOOLCHAIN"
          subtitle={tools ? `${toolsAvailable} of ${tools.tools.length} tools found on PATH` : 'Checking installed tools'}
          accent="green"
          right={
            <button className="icon-btn" title="Re-check tools" onClick={onRefreshTools} disabled={toolsLoading}>
              <Icon name="refresh" size={14} className={toolsLoading ? 'spin' : ''} />
            </button>
          }
        >
          {!tools ? (
            <div className="empty">Checking toolchain…</div>
          ) : (
            <ul className="tool-list">
              {tools.tools.map((t) => (
                <li key={t.id} className={`tool-row ${t.available ? '' : 'tool-missing'}`}>
                  <span className={`tool-dot ${t.available ? 'on' : 'off'}`} />
                  <div className="tool-main">
                    <div className="tool-name">
                      {t.name} <span className="tool-cat">{t.category}</span>
                    </div>
                    <div className="tool-version mono" title={t.version || undefined}>
                      {t.available ? t.version : 'not found on PATH'}
                    </div>
                  </div>
                  {t.available ? <Icon name="check" size={13} className="c-green" /> : <span className="tool-missing-label">MISSING</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
