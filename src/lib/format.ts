export function bytes(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let v = Math.abs(n);
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const sign = n < 0 ? '-' : '';
  return `${sign}${v.toFixed(i === 0 ? 0 : v >= 100 ? 0 : digits)} ${units[i]}`;
}

export function rate(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${bytes(n, 1)}/s`;
}

export function pct(n: number | null | undefined, digits = 0): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}

export function uptime(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts: string[] = [];
  if (d) parts.push(`${d}d`);
  if (h || d) parts.push(`${h}h`);
  parts.push(`${m}m`);
  return parts.join(' ');
}

export function timeAgo(ts: number | null | undefined): string {
  if (!ts) return '—';
  const diff = Math.max(0, Date.now() - ts);
  const s = Math.floor(diff / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export function clock(ms: number): string {
  const d = new Date(ms);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function dateTime(ms: number): string {
  const d = new Date(ms);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function shortenPath(p: string, max = 46): string {
  if (p.length <= max) return p;
  return `${p.slice(0, 12)}…${p.slice(-(max - 13))}`;
}

export function niceMax(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 10;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * mag >= v) return step * mag;
  }
  return 10 * mag;
}

const DEV_PORTS: Record<number, string> = {
  3000: 'Node / React dev',
  3001: 'Dev server',
  4200: 'Angular',
  4321: 'Astro',
  5000: 'Dev server / API',
  5173: 'Vite dev',
  5174: 'Vite dev',
  8000: 'HTTP dev server',
  8080: 'HTTP proxy',
  8081: 'Metro / HTTP',
  8888: 'Jupyter',
  9229: 'Node inspector',
  11434: 'Ollama',
  1234: 'LM Studio',
  5432: 'PostgreSQL',
  3306: 'MySQL',
  6379: 'Redis',
  27017: 'MongoDB',
  1433: 'SQL Server',
  19000: 'Expo / React Native',
  19006: 'Expo web',
};

export function portHint(port: number): string | null {
  return DEV_PORTS[port] || null;
}
