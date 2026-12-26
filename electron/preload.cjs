// ZERO DESK - secure bridge between the renderer and the main process
const { contextBridge, ipcRenderer } = require('electron');

const api = {
  // Window
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  // Config
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateConfig: (patch) => ipcRenderer.invoke('config:update', patch),
  pickFolder: () => ipcRenderer.invoke('dialog:pickFolder'),
  // System monitor
  getSnapshot: () => ipcRenderer.invoke('metrics:get'),
  onMetrics: (cb) => {
    const listener = (_e, snapshot) => cb(snapshot);
    ipcRenderer.on('metrics:tick', listener);
    return () => ipcRenderer.removeListener('metrics:tick', listener);
  },
  // Projects
  scanProjects: (force) => ipcRenderer.invoke('projects:scan', !!force),
  projectAction: (payload) => ipcRenderer.invoke('projects:action', payload),
  refreshGit: (projectPath) => ipcRenderer.invoke('projects:git', projectPath),
  getProjectDetail: (projectPath) => ipcRenderer.invoke('projects:detail', projectPath),
  getProjectDiff: (root, file, untracked) => ipcRenderer.invoke('projects:diff', { root, file, untracked: !!untracked }),
  runGit: (root, cmd, projectName) => ipcRenderer.invoke('git:run', { root, cmd, projectName }),
  // Services
  getPorts: () => ipcRenderer.invoke('services:ports'),
  getTools: () => ipcRenderer.invoke('services:tools'),
  getAiStatus: () => ipcRenderer.invoke('services:ai'),
  probeProvider: (payload) => ipcRenderer.invoke('services:ai:probe', payload),
  killPort: (pid, port) => ipcRenderer.invoke('services:killPort', { pid, port }),
  // Activity
  getActivity: () => ipcRenderer.invoke('activity:list'),
  addActivity: (entry) => ipcRenderer.invoke('activity:add', entry),
  clearActivity: () => ipcRenderer.invoke('activity:clear'),
  onActivity: (cb) => {
    const listener = (_e, list) => cb(list);
    ipcRenderer.on('activity:changed', listener);
    return () => ipcRenderer.removeListener('activity:changed', listener);
  },
  // Shell
  copyText: (text, label) => ipcRenderer.invoke('clipboard:write', { text, label }),
  openExternal: (url) => ipcRenderer.invoke('shell:external', url),
};

contextBridge.exposeInMainWorld('zero', Object.freeze(api));
