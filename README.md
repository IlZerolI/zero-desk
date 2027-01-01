# ZERO DESK

A native Windows desktop developer command center. Cyberpunk engineering-workstation look, dark and light themes. Built with Electron, React, Vite and TypeScript.

## Modules

- **Overview**  -  answers "what needs me now": at-a-glance cards, vitals with a live performance trend, an attention list (dirty trees, stale branches, branches behind upstream, exposed ports, AI servers offline, scan errors), development ports with copy / open / kill actions, recent activity, dirty projects and recently opened folders.
- **System Monitor**  -  real CPU, RAM, GPU (nvidia-smi or Windows counters), disk, network, uptime, processes and history graphs. Unsupported sensors show ` - `, never a fake zero.
- **Project Launcher**  -  scans configured folders and detects Git (branch, tracking, ahead/behind, changes, last commit, local branches), package scripts and known stack commands. Each project has a deep-dive view: Git status, branches, 15 recent commits, changed and untracked files with a side-by-side diff viewer, and action buttons (editor, folder, terminal, scripts). Scanning and Git inspection never modify repositories.
- **Services & Ports**  -  listening TCP ports with process names, bound address, "all interfaces" warnings, copy URL, open in browser, and kill the port owner after confirmation. Also reports the installed toolchain.
- **AI Providers**  -  Ollama, LM Studio, custom OpenAI-compatible endpoints, cloud API keys (presence only; key values are never shown or stored).
- **Activity**  -  every action ZERO DESK ran (project launches, dev commands, git runs, port kills, copies, URL opens) with its result, output viewer and filters. The latest 100 entries are kept locally.
- **Settings**  -  project directories, default editor, default terminal (cmd, PowerShell, Windows Terminal), telemetry interval, theme, AI endpoints.
- **Command palette**  -  `Ctrl+K` runs real actions: open folder / terminal / editor, copy path or URL, git status / diff / log, launch project scripts, kill a port owner, switch theme, rescan. Every state-changing or destructive action asks for confirmation first.

## Shortcuts

- `Ctrl+K`  -  open or close the command palette
- `Ctrl+1` … `Ctrl+7`  -  switch views
- `Esc`  -  close the top dialog
- `F12`  -  toggle developer tools

## Run

```bash
npm install
npm run dev        # Vite dev server on 127.0.0.1:5199
npm start          # build renderer + launch Electron
npm run typecheck  # TypeScript check
npm run package    # build + unpacked Windows app in release/
```

Config is stored at `%APPDATA%\ZERO DESK\zero-desk.config.json`. Default project directory: `C:\Users\Zero\OneDrive\Desktop\PROJECTS`.

## Notes

- GPU telemetry needs `nvidia-smi` or Windows GPU performance counters; otherwise it reports `unsupported`.
- Git inspection is read-only (`GIT_OPTIONAL_LOCKS=0`). The only Git commands the app can run itself are `status`, `diff` and `log`.
- Commands run only after an in-app confirmation modal, in a new terminal window.
- AI provider probes run in the Electron main process. An endpoint may reference an API key environment variable only when the name is UPPER_SNAKE_CASE and ends in `_API_KEY`, `_KEY`, `_TOKEN` or `_SECRET`; the key value is never written to disk or sent to the renderer.

## Security model

- Renderer runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` and a strict Content-Security-Policy. It talks to the main process only through the frozen `window.zero` API in `electron/preload.cjs`.
- Navigation away from the app page, popups, webviews and browser permission requests are blocked.
- Every IPC handler validates its input: project paths must sit inside a configured project directory, commands must match a plain `tool arg arg` pattern, Git commands are whitelisted, and file diffs and previews cannot escape the repository (symlinks are resolved and re-checked).
- No secrets live in the code. Configuration is local. `.env` files, keys, databases and logs are gitignored.
