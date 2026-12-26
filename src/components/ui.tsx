import React, { useId } from 'react';
import { niceMax } from '../lib/format';

const ICONS: Record<string, React.ReactNode> = {
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  system: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </>
  ),
  projects: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  services: (
    <>
      <rect x="3" y="4" width="18" height="7" rx="2" />
      <rect x="3" y="13" width="18" height="7" rx="2" />
      <path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6" />
    </>
  ),
  ai: (
    <>
      <path d="M11 3l1.6 4.4L17 9l-4.4 1.6L11 15l-1.6-4.4L5 9l4.4-1.6z" />
      <path d="M18.5 14l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
    </>
  ),
  settings: (
    <>
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  refresh: <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />,
  code: <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" />,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3zM3 10h18l-2 8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  terminal: <path d="M4 17l6-5-6-5M12 19h8" />,
  play: <path d="M7 4l13 8-13 8z" />,
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  check: <path d="M4 12l5 5L20 6" />,
  warn: <path d="M12 3l10 18H2zM12 9v5M12 17.5v.01" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  minimize: <path d="M5 12h14" />,
  maximize: <rect x="5" y="5" width="14" height="14" rx="1" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  branch: (
    <>
      <circle cx="6" cy="5" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="7" r="2" />
      <path d="M6 7v10M18 9c0 5-6 4-10 7" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  disk: (
    <>
      <ellipse cx="12" cy="5.5" rx="8" ry="3" />
      <path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </>
  ),
  net: <path d="M12 20V10M6 14l6-6 6 6M4 4h16" />,
  activity: <path d="M3 12h4l2.5-7 4 14 2.5-7H21" />,
  palette: (
    <>
      <path d="M4 6h16M4 12h10M4 18h7" />
      <path d="M17 15l3 3-3 3" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z" />,
  back: <path d="M15 5l-7 7 7 7" />,
  file: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
    </>
  ),
  power: (
    <>
      <path d="M12 3v8" />
      <path d="M6.3 6.5a8 8 0 1 0 11.4 0" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </>
  ),
};

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name] || null}
    </svg>
  );
}

export function Panel({
  title,
  subtitle,
  right,
  children,
  className = '',
  accent = 'cyan',
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  accent?: 'cyan' | 'magenta' | 'amber' | 'green';
}) {
  return (
    <section className={`panel accent-${accent} ${className}`}>
      {(title || right) && (
        <header className="panel-head">
          <div className="panel-title-wrap">
            {title && <h2 className="panel-title">{title}</h2>}
            {subtitle && <span className="panel-sub">{subtitle}</span>}
          </div>
          {right && <div className="panel-right">{right}</div>}
        </header>
      )}
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function Ring({
  value,
  label,
  sub,
  color = 'var(--cyan)',
  size = 116,
  note,
}: {
  value: number | null | undefined;
  label: string;
  sub?: string;
  color?: string;
  size?: number;
  note?: string;
}) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const known = typeof value === 'number' && Number.isFinite(value);
  const v = known ? Math.max(0, Math.min(100, value as number)) : 0;
  return (
    <div className="ring" style={{ width: size }}>
      <div className="ring-svg-wrap" style={{ width: size, height: size }}>
        <svg viewBox="0 0 110 110" width={size} height={size}>
          <circle cx="55" cy="55" r={r} className="ring-track" />
          {known && (
            <circle
              cx="55"
              cy="55"
              r={r}
              stroke={color}
              className="ring-val"
              strokeDasharray={`${(v / 100) * c} ${c}`}
              strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 5px ${color})` }}
            />
          )}
          <text x="55" y="59" textAnchor="middle" className="ring-num" style={{ fill: known ? 'var(--text)' : 'var(--muted)' }}>
            {known ? Math.round(value as number) : '—'}
          </text>
          {known && (
            <text x="55" y="71" textAnchor="middle" className="ring-unit">
              %
            </text>
          )}
          {!known && note && (
            <text x="55" y="72" textAnchor="middle" className="ring-note">
              {note}
            </text>
          )}
        </svg>
      </div>
      <div className="ring-label">{label}</div>
      {sub && <div className="ring-sub">{sub}</div>}
    </div>
  );
}

export interface ChartSeries {
  name: string;
  color: string;
  values: (number | null)[];
}

export function TrendChart({
  series,
  height = 170,
  fixedMax = false,
  yMax,
  formatValue = (v: number) => `${Math.round(v)}%`,
}: {
  series: ChartSeries[];
  height?: number;
  fixedMax?: boolean;
  yMax?: number;
  formatValue?: (v: number) => string;
}) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const W = 720;
  const padL = 4;
  const padR = 4;
  const padT = 8;
  const padB = 8;
  const n = Math.max(2, ...series.map((s) => s.values.length));
  const flat = series.flatMap((s) => s.values).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const rawMax = flat.length ? Math.max(...flat) : 0;
  const top = fixedMax && yMax ? yMax : niceMax(rawMax || 1);
  const base = height - padB;
  const x = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - Math.min(v, top) / top) * (height - padT - padB);

  const paths = series.map((s) => {
    let line = '';
    let area = '';
    let open = false;
    let startX = 0;
    let lastX = 0;
    s.values.forEach((val, i) => {
      if (val == null || !Number.isFinite(val)) {
        if (open) {
          area += `L${lastX.toFixed(1)} ${base.toFixed(1)}L${startX.toFixed(1)} ${base.toFixed(1)}Z`;
          open = false;
        }
        return;
      }
      const px = x(i);
      const py = y(val);
      if (!open) {
        line += `M${px.toFixed(1)} ${py.toFixed(1)}`;
        area += `M${px.toFixed(1)} ${base.toFixed(1)}L${px.toFixed(1)} ${py.toFixed(1)}`;
        startX = px;
        open = true;
      } else {
        line += `L${px.toFixed(1)} ${py.toFixed(1)}`;
        area += `L${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      lastX = px;
    });
    if (open) area += `L${lastX.toFixed(1)} ${base.toFixed(1)}L${startX.toFixed(1)} ${base.toFixed(1)}Z`;
    return { line, area };
  });

  const latest = series.map((s) => {
    for (let i = s.values.length - 1; i >= 0; i -= 1) {
      const v = s.values[i];
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }
    return null;
  });

  return (
    <div className="chart-wrap">
      <div className="chart" style={{ height }}>
        <div className="chart-y">
          <span>{formatValue(top)}</span>
          <span>{formatValue(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="chart-plot">
          <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="chart-svg" style={{ height }}>
            <defs>
              {series.map((s, i) => (
                <linearGradient key={i} id={`${gid}-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.32" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0" />
                </linearGradient>
              ))}
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
              <line
                key={f}
                x1={0}
                x2={W}
                y1={padT + f * (height - padT - padB)}
                y2={padT + f * (height - padT - padB)}
                className="chart-grid"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {paths.map((p, i) => (p.area ? <path key={`a${i}`} d={p.area} fill={`url(#${gid}-${i})`} /> : null))}
            {paths.map((p, i) =>
              p.line ? (
                <path
                  key={`l${i}`}
                  d={p.line}
                  fill="none"
                  stroke={series[i].color}
                  strokeWidth={1.8}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  style={{ filter: `drop-shadow(0 0 3px ${series[i].color})` }}
                />
              ) : null
            )}
          </svg>
          {flat.length === 0 && <div className="chart-empty">COLLECTING SAMPLES…</div>}
        </div>
      </div>
      {series.some((s) => s.name) && (
        <div className="chart-legend">
          {series.map((s, i) => (
            <span className="legend-item" key={i}>
              <i style={{ background: s.color, boxShadow: `0 0 6px ${s.color}` }} />
              {s.name}
              <b>{latest[i] != null ? formatValue(latest[i] as number) : '—'}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function Meter({
  value,
  color = 'var(--cyan)',
  height = 6,
}: {
  value: number | null | undefined;
  color?: string;
  height?: number;
}) {
  const known = typeof value === 'number' && Number.isFinite(value);
  const v = known ? Math.max(0, Math.min(100, value as number)) : 0;
  return (
    <div className="meter" style={{ height }}>
      <div
        className={`meter-fill ${known ? '' : 'meter-unknown'}`}
        style={known ? { width: `${v}%`, background: color, boxShadow: `0 0 8px ${color}` } : { width: '100%' }}
      />
    </div>
  );
}

export function Pill({ tone = 'muted', children }: { tone?: 'ok' | 'warn' | 'bad' | 'info' | 'muted' | 'accent'; children: React.ReactNode }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function Empty({ icon = 'folder', title, children }: { icon?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon name={icon} size={20} />
      </div>
      <div className="empty-title">{title}</div>
      {children && <div className="empty-text">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, color }: { label: string; value: React.ReactNode; hint?: React.ReactNode; color?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value" style={color ? { color } : undefined}>
        {value}
      </div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}
