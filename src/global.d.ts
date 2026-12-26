import type {
  ActivityEntry,
  AiResult,
  AppConfig,
  DiffResult,
  GitDetail,
  GitInfo,
  GitRunResult,
  PortsResult,
  ProjectScanResult,
  Snapshot,
  ToolsResult,
  ActionType,
} from './types';

export interface ZeroApi {
  windowControl: (action: 'minimize' | 'maximize' | 'close') => Promise<{ maximized: boolean }>;
  getConfig: () => Promise<AppConfig>;
  updateConfig: (patch: Partial<AppConfig>) => Promise<AppConfig>;
  pickFolder: () => Promise<string | null>;
  getSnapshot: () => Promise<Snapshot | null>;
  onMetrics: (cb: (snapshot: Snapshot) => void) => () => void;
  scanProjects: (force?: boolean) => Promise<ProjectScanResult>;
  projectAction: (payload: { type: ActionType; path: string; command?: string; editor?: string }) => Promise<{ ok: boolean; error?: string; editor?: string; terminal?: string }>;
  refreshGit: (projectPath: string) => Promise<GitInfo>;
  getProjectDetail: (projectPath: string) => Promise<GitDetail>;
  getProjectDiff: (root: string, file: string, untracked?: boolean) => Promise<DiffResult>;
  runGit: (root: string, cmd: 'status' | 'diff' | 'log', projectName?: string) => Promise<GitRunResult>;
  getPorts: () => Promise<PortsResult>;
  getTools: () => Promise<ToolsResult>;
  getAiStatus: () => Promise<AiResult>;
  probeProvider: (payload: { url: string; apiKeyEnv?: string }) => Promise<{ ok: boolean; error?: string; modelCount?: number; models?: string[]; keyPresent?: boolean }>;
  killPort: (pid: number, port?: number) => Promise<{ ok: boolean; error?: string; killed?: string }>;
  getActivity: () => Promise<ActivityEntry[]>;
  addActivity: (entry: Partial<ActivityEntry>) => Promise<ActivityEntry[]>;
  clearActivity: () => Promise<ActivityEntry[]>;
  onActivity: (cb: (list: ActivityEntry[]) => void) => () => void;
  copyText: (text: string, label?: string) => Promise<{ ok: boolean }>;
  openExternal: (url: string) => Promise<boolean>;
}

declare global {
  interface Window {
    zero: ZeroApi;
  }
}
