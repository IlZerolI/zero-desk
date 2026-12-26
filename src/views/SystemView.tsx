import React, { useState } from 'react';
import type { Snapshot } from '../types';
import { Panel, Ring, TrendChart, Meter, Pill, Stat, Icon } from '../components/ui';
import { bytes, pct, rate, uptime } from '../lib/format';

export default function SystemView({ snapshot, intervalMs = 2000, stale = false }: { snapshot: Snapshot | null; intervalMs?: number; stale?: boolean }) {
  if (!snapshot) {
    return (
      <div className="view">
        <Panel title="SYSTEM MONITOR">
          <div className="empty">Waiting for the first telemetry sample…</div>
        </Panel>
      </div>
    );
  }

  const { cpu, mem, gpu, disks, net, processes, host, history } = snapshot;
  const gpuDevice = gpu.devices[0] || null;
  const gpuKnown = gpu.status !== 'unsupported';

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1 className="view-title">SYSTEM MONITOR</h1>
          <p className="view-desc">Live telemetry from this machine. Unsupported sensors show “—” and never a fake zero.</p>
        </div>
        <div className="view-meta">
          <Pill tone={stale ? 'warn' : 'ok'}>{stale ? 'STALE' : `LIVE · ${intervalMs / 1000}s`}</Pill>
          <span className="mono muted">UPTIME {uptime(snapshot.uptime)}</span>
        </div>
      </div>

      <div className="grid">
        {/* CPU */}
        <Panel
          className="col-6"
          title="PROCESSOR"
          subtitle={cpu.brand || 'CPU'}
          accent="cyan"
          right={<Pill tone="info">{cpu.cores} threads{cpu.physicalCores ? ` · ${cpu.physicalCores} cores` : ''}{cpu.speed ? ` · ${cpu.speed.toFixed(2)} GHz` : ''}</Pill>}
        >
          <div className="row-split">
            <Ring value={cpu.load} label="TOTAL LOAD" color="var(--cyan)" sub={cpu.load != null ? `${cpu.load.toFixed(1)}% busy` : 'unavailable'} size={118} />
            <div className="grow">
              <TrendChart height={128} series={[{ name: 'CPU', color: 'var(--cyan)', values: history.map((h) => h.cpu) }]} fixedMax yMax={100} />
            </div>
          </div>
          {cpu.perCore.length > 0 && (
            <div className="cores">
              {cpu.perCore.map((v, i) => (
                <div className="core" key={i} title={`Core ${i}: ${pct(v, 1)}`}>
                  <Meter value={v} color={v > 85 ? 'var(--red)' : v > 60 ? 'var(--amber)' : 'var(--cyan)'} height={5} />
                  <span className="core-id">{String(i).padStart(2, '0')}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Memory */}
        <Panel
          className="col-6"
          title="MEMORY"
          subtitle="Physical RAM"
          accent="magenta"
          right={<Pill tone={mem.percent != null && mem.percent > 90 ? 'bad' : 'info'}>{pct(mem.percent, 1)} used</Pill>}
        >
          <div className="row-split">
            <Ring
              value={mem.percent}
              label="RAM LOAD"
              color="var(--magenta)"
              sub={mem.used != null ? `${bytes(mem.used)} / ${bytes(mem.total)}` : ''}
              size={118}
            />
            <div className="grow">
              <TrendChart height={128} series={[{ name: 'RAM', color: 'var(--magenta)', values: history.map((h) => h.mem) }]} fixedMax yMax={100} />
            </div>
          </div>
          <div className="kv-grid">
            <Stat label="USED" value={bytes(mem.used)} />
            <Stat label="AVAILABLE" value={bytes(mem.available)} />
            <Stat label="TOTAL" value={bytes(mem.total)} />
            <Stat
              label="PAGEFILE / SWAP"
              value={mem.swapTotal ? `${bytes(mem.swapUsed)} / ${bytes(mem.swapTotal)}` : '—'}
            />
          </div>
        </Panel>

        {/* GPU */}
        <Panel
          className="col-6"
          title="GRAPHICS"
          subtitle={gpu.mode === 'init' ? 'Detecting GPU telemetry' : gpu.status === 'ok' ? 'Full telemetry' : gpu.status === 'partial' ? 'Partial telemetry' : 'Telemetry unavailable'}
          accent="green"
          right={
            <Pill tone={gpu.status === 'ok' ? 'ok' : gpu.status === 'partial' ? 'warn' : 'muted'}>
              {gpu.status === 'ok' ? 'ONLINE' : gpu.status === 'partial' ? 'PARTIAL' : 'UNSUPPORTED'}
            </Pill>
          }
        >
          {gpu.status === 'unsupported' && (
            <div className="notice notice-muted">
              <Icon name="warn" size={14} />
              <span>
                GPU utilization and memory are <b>not available</b> on this machine. {gpu.reason}
              </span>
            </div>
          )}
          {gpu.status === 'partial' && gpu.reason && (
            <div className="notice notice-warn">
              <Icon name="warn" size={14} />
              <span>{gpu.reason}</span>
            </div>
          )}

          {gpu.devices.length === 0 ? (
            <div className="empty">{gpu.mode === 'init' ? 'Detecting GPU adapter…' : 'No GPU adapter was detected.'}</div>
          ) : (
            <>
              {gpu.devices.map((d, i) => (
                <div className="gpu-device" key={i}>
                  <div className="gpu-name">
                    <Icon name="bolt" size={14} /> {d.name}
                  </div>
                  <div className="row-split">
                    <Ring
                      value={d.util}
                      label="GPU LOAD"
                      color="var(--green)"
                      size={112}
                      note={gpuKnown ? 'n/a' : 'N/A'}
                      sub={d.util != null ? `${d.util.toFixed(1)}%` : gpuKnown ? 'unsupported' : 'not measurable'}
                    />
                    <div className="grow">
                      <div className="kv-grid kv-2">
                        <Stat
                          label="VRAM USED"
                          value={d.memUsedMB != null ? `${d.memUsedMB.toLocaleString()} MB` : '—'}
                          hint={d.memTotalMB != null ? `of ${d.memTotalMB.toLocaleString()} MB` : gpuKnown ? 'driver does not report total' : 'unsupported'}
                        />
                        <Stat label="TEMPERATURE" value={d.tempC != null ? `${d.tempC} °C` : '—'} hint={d.tempC == null ? 'not reported' : undefined} />
                      </div>
                      {d.memUsedMB != null && d.memTotalMB != null && d.memTotalMB > 0 && (
                        <div className="mt-8">
                          <Meter value={(d.memUsedMB / d.memTotalMB) * 100} color="var(--green)" height={7} />
                        </div>
                      )}
                      {i === 0 && (
                        <div className="mt-12">
                          <TrendChart
                            height={104}
                            series={[{ name: 'GPU', color: 'var(--green)', values: history.map((h) => h.gpu) }]}
                            fixedMax
                            yMax={100}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {gpu.mode !== 'none' && <div className="source-note">Source: {gpu.mode === 'nvidia' ? 'nvidia-smi' : 'Windows GPU performance counters'}</div>}
            </>
          )}
        </Panel>

        {/* Network */}
        <Panel
          className="col-6"
          title="NETWORK"
          subtitle="Throughput across active interfaces"
          accent="cyan"
          right={<Pill tone="info">{net.activeIfaces.length ? net.activeIfaces[0] : 'idle'}</Pill>}
        >
          <div className="net-now">
            <Stat label="▼ DOWNLOAD" value={rate(net.rx_sec)} color="var(--cyan)" />
            <Stat label="▲ UPLOAD" value={rate(net.tx_sec)} color="var(--magenta)" />
          </div>
          <TrendChart
            height={136}
            series={[
              { name: 'RX', color: 'var(--cyan)', values: history.map((h) => h.rx) },
              { name: 'TX', color: 'var(--magenta)', values: history.map((h) => h.tx) },
            ]}
            formatValue={(v) => rate(v)}
          />
          {net.activeIfaces.length > 0 && <div className="source-note">Active: {net.activeIfaces.join(', ')}</div>}
        </Panel>

        {/* Storage */}
        <Panel className="col-7" title="STORAGE" subtitle="Mounted volumes" accent="amber" right={<Pill tone="info">{disks.length} volume{disks.length === 1 ? '' : 's'}</Pill>}>
          {disks.length === 0 ? (
            <div className="empty">No mounted volumes were reported.</div>
          ) : (
            <div className="disk-list">
              {disks.map((d) => (
                <div className="disk-row" key={d.mount + d.fs}>
                  <div className="disk-head">
                    <span className="disk-mount">{d.mount}</span>
                    <span className="mono muted">{d.type || d.fs}</span>
                    <span className="disk-size">
                      <b>{bytes(d.used)}</b> / {bytes(d.size)}
                    </span>
                    <span className="disk-avail">{bytes(d.available)} free</span>
                    <Pill tone={d.usePercent > 90 ? 'bad' : d.usePercent > 75 ? 'warn' : 'ok'}>{pct(d.usePercent, 1)}</Pill>
                  </div>
                  <Meter value={d.usePercent} color={d.usePercent > 90 ? 'var(--red)' : d.usePercent > 75 ? 'var(--amber)' : 'var(--amber)'} height={7} />
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Host */}
        <Panel className="col-5" title="HOST" subtitle="Machine identity" accent="magenta">
          <div className="kv-list">
            <div><span>Hostname</span><b>{host.hostname}</b></div>
            <div><span>User</span><b>{host.user || '—'}</b></div>
            <div><span>Operating system</span><b>{host.os}</b></div>
            <div><span>Architecture</span><b>{host.arch}</b></div>
            <div><span>Uptime</span><b>{uptime(snapshot.uptime)}</b></div>
            <div><span>Processes</span><b>{processes.all ?? '—'}{processes.running ? ` (${processes.running} running)` : ''}</b></div>
            <div><span>Sample time</span><b>{new Date(snapshot.ts).toLocaleTimeString()}</b></div>
          </div>
        </Panel>

        {/* Processes */}
        <Panel className="col-12" title="PROCESSES" subtitle="Top 40 processes by CPU" accent="cyan" right={<span className="mono muted">{processes.all ?? '—'} total</span>}>
          <ProcessTable snapshot={snapshot} />
        </Panel>
      </div>
    </div>
  );
}

export function ProcessTable({ snapshot, compact = false }: { snapshot: Snapshot; compact?: boolean }) {
  const [sort, setSort] = useState<'cpu' | 'mem' | 'name'>('cpu');
  const [query, setQuery] = useState('');
  const all = snapshot.processes.top;
  const q = compact ? '' : query.trim().toLowerCase();
  const rows = all
    .filter((p) => !q || p.name.toLowerCase().includes(q) || String(p.pid).includes(q))
    .sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'mem') return b.mem - a.mem;
      return b.cpu - a.cpu;
    });
  if (all.length === 0) return <div className="empty">Process list is not available.</div>;
  return (
    <>
      {!compact && (
        <div className="proc-toolbar">
          <div className="search-box">
            <Icon name="search" size={13} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter the top 40 processes by name or PID…"
            />
            {query && (
              <button className="clear-btn" onClick={() => setQuery('')} title="Clear filter">
                ×
              </button>
            )}
          </div>
          <span className="mono muted">
            {rows.length} of {all.length}
          </span>
        </div>
      )}
      {rows.length === 0 ? (
        <div className="empty small">No process in the top 40 matches “{query.trim()}”.</div>
      ) : (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th className="w-pid">PID</th>
            <th className="sortable" onClick={() => setSort('name')}>
              PROCESS {sort === 'name' ? '▾' : ''}
            </th>
            <th className="num sortable" onClick={() => setSort('cpu')}>
              CPU {sort === 'cpu' ? '▾' : ''}
            </th>
            <th className="num sortable" onClick={() => setSort('mem')}>
              MEM {sort === 'mem' ? '▾' : ''}
            </th>
            <th className="num">RSS</th>
            <th className="w-bar">LOAD</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, compact ? 6 : 14).map((p) => (
            <tr key={p.pid}>
              <td className="mono muted">{p.pid}</td>
              <td className="proc-name">{p.name}</td>
              <td className="num mono">{p.cpu.toFixed(1)}%</td>
              <td className="num mono">{p.mem.toFixed(1)}%</td>
              <td className="num mono muted">{bytes(p.memRss)}</td>
              <td className="w-bar">
                <Meter value={Math.min(100, p.cpu)} color={p.cpu > 50 ? 'var(--red)' : 'var(--cyan)'} height={5} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
      )}
    </>
  );
}
