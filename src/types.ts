export interface HistoryPoint {
  t: number;
  cpu: number | null;
  mem: number | null;
  gpu: number | null;
  rx: number;
  tx: number;
}

export interface GpuDevice {
  name: string;
  util: number | null;
  memUsedMB: number | null;
  memTotalMB: number | null;
  tempC: number | null;
}

export interface GpuInfo {
  status: 'ok' | 'partial' | 'unsupported';
  mode: string;
  reason: string;
  devices: GpuDevice[];
}

export interface DiskInfo {
  fs: string;
  mount: string;
  type: string;
  size: number;
  used: number;
  available: number;
  usePercent: number;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
  memRss: number;
}

export interface Snapshot {
  ts: number;
  host: { hostname: string; user: string; os: string; arch: string; platform: string };
  cpu: {
    manufacturer: string;
    brand: string;
    cores: number;
    physicalCores: number;
    speed: number;
    load: number | null;
    perCore: number[];
  };
  mem: {
    total: number;
    used: number | null;
    available: number | null;
    percent: number | null;
    swapTotal: number | null;
    swapUsed: number | null;
  };
  gpu: GpuInfo;
  disks: DiskInfo[];
  net: { rx_sec: number; tx_sec: number; activeIfaces: string[] };
  uptime: number;
  processes: { all: number | null; running: number | null; top: ProcessInfo[] };
  history: HistoryPoint[];
}

export interface ProjectCommand {
  label: string;
  command: string;
  kind: string;
}

export interface ProjectScript {
  name: string;
  command: string;
}

export interface GitCommit {
  hash: string;
  subject: string;
  when: string;
  author: string;
  ts?: number | null;
}

export interface GitBranch {
  name: string;
  lastCommitAt: number | null;
  subject: string;
}

export interface GitInfo {
  isRepo: boolean;
  branch?: string | null;
  detached?: boolean;
  upstream?: string | null;
  ahead?: number;
  behind?: number;
  dirty?: boolean;
  changes?: { modified: number; staged: number; untracked: number; deleted: number; total: number };
  head?: string | null;
  lastCommit?: GitCommit | null;
  lastCommitAt?: number | null;
  branches?: GitBranch[];
  error?: string | null;
}

export interface GitFile {
  path: string;
  shown: string;
  code: string;
  untracked: boolean;
  staged: boolean;
  unstaged: boolean;
}

export interface GitDetail extends GitInfo {
  root?: string | null;
  commits?: GitCommit[];
  files?: GitFile[];
  statusError?: string | null;
}

export interface DiffResult {
  ok: boolean;
  text: string;
  truncated: boolean;
  binary?: boolean;
  staged?: boolean;
  note?: string | null;
  error?: string | null;
}

export interface GitRunResult {
  ok: boolean;
  cmd: string;
  text: string;
  error?: string | null;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  rootDir: string;
  stacks: string[];
  stackIds: string[];
  description: string;
  version: string;
  gitRoot: string | null;
  gitRootRelative: string | null;
  git: GitInfo;
  scripts?: ProjectScript[];
  commands: ProjectCommand[];
}

export interface EditorInfo {
  id: string;
  name: string;
  bin: string;
  available: boolean;
}

export interface RecentEntry {
  path: string;
  at: number;
}

export interface ProjectScanResult {
  scannedAt: number;
  roots: string[];
  projects: Project[];
  errors: { path: string; message: string }[];
  total: number;
  gitCount: number;
  dirtyCount: number;
  editors: EditorInfo[];
  activeEditors: EditorInfo[];
  recent: RecentEntry[];
  configuredEditor: string;
}

export interface PortInfo {
  protocol: string;
  address: string;
  port: number;
  pid: number;
  process: string;
  exposed: boolean;
  loopback: boolean;
}

export interface PortsResult {
  ok: boolean;
  ports: PortInfo[];
  error: string | null;
  ts: number;
}

export interface ToolInfo {
  id: string;
  name: string;
  category: string;
  available: boolean;
  version: string | null;
}

export interface ToolsResult {
  tools: ToolInfo[];
  ts: number;
}

export interface AiProvider {
  id: string;
  name: string;
  kind: 'local' | 'cloud' | 'custom';
  status: 'online' | 'offline' | 'empty' | 'configured' | 'not-configured';
  url?: string;
  envVar?: string | null;
  description: string;
  models: string[];
  modelCount?: number;
  detail: string;
}

export interface AiResult {
  providers: AiProvider[];
  ts: number;
  localOnline: number;
}

export interface AiEndpoint {
  name: string;
  url: string;
  apiKeyEnv: string;
}

export type ActivityKind = 'project' | 'command' | 'git' | 'port' | 'copy' | 'system' | 'settings';

export interface ActivityEntry {
  id: string;
  ts: number;
  kind: ActivityKind | string;
  label: string;
  detail: string;
  ok: boolean;
  output?: string;
}

export interface AppConfig {
  projectDirs: string[];
  editor: string;
  terminal: string;
  theme: 'dark' | 'light';
  recent: RecentEntry[];
  aiEndpoints: AiEndpoint[];
  metricsIntervalMs: number;
  activity?: ActivityEntry[];
}

export type ActionType = 'editor' | 'explorer' | 'terminal' | 'command';

export type TabId = 'overview' | 'system' | 'projects' | 'services' | 'ai' | 'activity' | 'settings';
