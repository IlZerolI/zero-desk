// ZERO DESK - real-time system monitor (CPU, RAM, GPU, disk, network, uptime, processes)
const si = require('systeminformation');
const os = require('os');
const { execFile } = require('child_process');

const HISTORY_MAX = 180; // ~6 min at 2s interval

function run(file, args, timeout = 3000) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr ? String(stderr).trim() || err.message : err.message));
      resolve(String(stdout));
    });
  });
}

// PowerShell helper: pass the script as -EncodedCommand to avoid quoting issues.
function runPowerShell(script, timeout = 6000) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], timeout);
}

const GPU_COUNTER_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$out = @{ utilOk = $false; util = @(); mem = @() }
try {
  $eng = (Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction Stop).CounterSamples
  $out.utilOk = $true
  $out.util = @($eng | Where-Object { $_.CookedValue -gt 0.01 } | ForEach-Object { @{ i = $_.InstanceName; v = [double]$_.CookedValue } })
} catch {}
try {
  $mem = (Get-Counter '\\GPU Adapter Memory(*)\\Dedicated Usage' -ErrorAction Stop).CounterSamples
  $out.mem = @($mem | Where-Object { $_.CookedValue -gt 0 } | ForEach-Object { @{ i = $_.InstanceName; v = [double]$_.CookedValue } })
} catch {}
$out | ConvertTo-Json -Compress -Depth 4
`;

function groupGpuUtil(samples) {
  // Instance name: pid_1234_luid_0x00000000_0x0000ABCD_phys_0_eng_0_engtype_3D
  const groups = new Map();
  for (const s of samples || []) {
    const m = /luid_(0x[0-9a-fA-F]+_0x[0-9a-fA-F]+).*engtype_(.+)$/.exec(s.i || '');
    if (!m) continue;
    const key = m[1] + '|' + m[2];
    groups.set(key, (groups.get(key) || 0) + Number(s.v || 0));
  }
  let max = 0;
  for (const v of groups.values()) if (v > max) max = v;
  return Math.min(100, Math.round(max * 10) / 10);
}

function groupGpuMemory(samples) {
  // Instance name: pid_1234_luid_0x00000000_0x0000ABCD_phys_0
  const byLuid = new Map();
  for (const s of samples || []) {
    const m = /luid_(0x[0-9a-fA-F]+_0x[0-9a-fA-F]+)/.exec(s.i || '');
    if (!m) continue;
    byLuid.set(m[1], (byLuid.get(m[1]) || 0) + Number(s.v || 0));
  }
  let max = 0;
  for (const v of byLuid.values()) if (v > max) max = v;
  return max > 0 ? Math.round(max / (1024 * 1024)) : 0; // bytes -> MB
}

class Monitor {
  constructor() {
    this.history = [];
    this.lastSample = null;
    this.busy = false;
    this.timer = null;
    this.onSample = null;
    this.gpuMode = 'none';
    this.gpuReady = false;
    this.gpuReason = '';
    this.gpuAdapters = [];
    this.staticInfo = {};
  }

  async init() {
    const [cpu, mem, osInfo, graphics] = await Promise.all([
      si.cpu().catch(() => ({})),
      si.mem().catch(() => ({})),
      si.osInfo().catch(() => ({})),
      si.graphics().catch(() => ({ controllers: [] })),
    ]);
    const user = (() => {
      try { return os.userInfo().username; } catch { return ''; }
    })();
    this.staticInfo = {
      host: {
        hostname: os.hostname(),
        user,
        os: [osInfo.distro, osInfo.release].filter(Boolean).join(' ') || 'Windows',
        arch: osInfo.arch || process.arch,
        platform: osInfo.platform || process.platform,
      },
      cpuModel: {
        manufacturer: cpu.manufacturer || '',
        brand: cpu.brand || '',
        cores: cpu.cores || os.cpus().length,
        physicalCores: cpu.physicalCores || 0,
        speed: cpu.speed || 0,
      },
      memTotal: mem.total || os.totalmem(),
      processesTotal: 0,
    };
    this.gpuAdapters = (graphics.controllers || [])
      .filter((c) => c && c.model && !/microsoft basic/i.test(c.model))
      .map((c) => ({
        name: c.model,
        vendor: c.vendor || '',
        vramMB: typeof c.vram === 'number' && c.vram > 0 ? c.vram : null,
        vramDynamic: !!c.vramDynamic,
      }));
    // Probing GPU counters can take 20-40 s on Windows. Run it in the background so
    // CPU, memory, disk and network telemetry start right away instead of waiting.
    this.gpuReady = false;
    this.initGpu()
      .catch(() => {})
      .finally(() => { this.gpuReady = true; });
  }

  async nvidiaSample() {
    const out = await run(
      'nvidia-smi',
      ['--query-gpu=index,name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'],
      2500
    );
    const rows = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!rows.length) throw new Error('nvidia-smi returned no GPUs');
    const devices = rows.map((row) => {
      const parts = row.split(',').map((p) => p.trim());
      const num = (v) => (v === '' || v === '[N/A]' || v == null ? null : Number(v));
      return {
        name: parts[1] || 'NVIDIA GPU',
        util: num(parts[2]),
        memUsedMB: num(parts[3]),
        memTotalMB: num(parts[4]),
        tempC: num(parts[5]),
      };
    });
    return devices;
  }

  async windowsCounterSample(timeout = 20000) {
    const out = await runPowerShell(GPU_COUNTER_SCRIPT, timeout);
    const json = JSON.parse(out.trim().split(/\r?\n/).pop());
    return {
      utilOk: !!json.utilOk,
      util: groupGpuUtil(json.util),
      memUsedMB: groupGpuMemory(json.mem),
    };
  }

  async initGpu() {
    // 1. NVIDIA: nvidia-smi gives util + memory + temperature.
    try {
      await this.nvidiaSample();
      this.gpuMode = 'nvidia';
      return;
    } catch { /* not available */ }

    // 2. Windows performance counters (GPU Engine / GPU Adapter Memory).
    // The first Get-Counter call can be slow while the system is busy, so retry once with a long timeout.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const probe = await this.windowsCounterSample(attempt === 0 ? 25000 : 40000);
        if (probe.utilOk) {
          this.gpuMode = 'windows';
          this._windowsProbe = probe;
          return;
        }
        this.gpuReason = 'Windows GPU performance counters are not available on this machine.';
        break;
      } catch {
        this.gpuReason = attempt === 0
          ? 'Windows GPU performance counters did not answer in time.'
          : 'Windows GPU performance counters are not available on this machine.';
      }
    }
    this.gpuMode = 'none';
  }

  async sampleGpu() {
    if (!this.gpuReady) {
      return {
        status: 'partial',
        mode: 'init',
        reason: 'Detecting GPU telemetry…',
        devices: this.gpuAdapters.map((a) => ({ name: a.name, util: null, memUsedMB: null, memTotalMB: a.vramMB, tempC: null })),
      };
    }
    if (this.gpuMode === 'nvidia') {
      const devices = await this.nvidiaSample();
      return {
        status: 'ok',
        mode: 'nvidia-smi',
        reason: '',
        devices,
      };
    }
    if (this.gpuMode === 'windows') {
      const names = this.gpuAdapters;
      const list = names.length ? names : [{ name: 'GPU adapter', vramMB: null }];
      // Counters are aggregated by Windows. Attribute them to the hardware GPU, not to a virtual display adapter.
      const VIRTUAL = /parsec|virtual|remote|indirect|basic display|mirror/i;
      let primary = list.findIndex((a) => !VIRTUAL.test(a.name || ''));
      if (primary < 0) primary = 0;
      const ordered = [list[primary], ...list.filter((_, i) => i !== primary)];
      let s = null;
      try {
        s = await this.windowsCounterSample();
      } catch {
        // One slow or failed counter read must not turn working telemetry into "unsupported".
        return {
          status: 'partial',
          mode: 'windows-counters',
          reason: 'A GPU counter read timed out. Values return on the next sample.',
          devices: ordered.map((a) => ({
            name: a.name,
            util: null,
            memUsedMB: null,
            memTotalMB: a.vramMB,
            tempC: null,
          })),
        };
      }
      const devices = ordered.map((a, idx) => ({
        name: a.name,
        util: idx === 0 ? s.util : null,
        memUsedMB: idx === 0 ? s.memUsedMB : null,
        memTotalMB: a.vramMB,
        tempC: null,
      }));
      const reason = names.length > 1
        ? 'Utilization and memory are reported for the primary adapter only.'
        : ordered[0].vramMB
          ? 'Temperature is not reported by Windows GPU counters.'
          : 'Memory total is not reported by the driver.';
      return {
        status: 'partial',
        mode: 'windows-counters',
        reason,
        devices,
      };
    }
    return {
      status: 'unsupported',
      mode: 'none',
      reason: this.gpuReason || 'No supported GPU telemetry interface was found (nvidia-smi or Windows GPU counters).',
      devices: this.gpuAdapters.map((a) => ({ name: a.name, util: null, memUsedMB: null, memTotalMB: a.vramMB, tempC: null })),
    };
  }

  async sample() {
    if (this.busy) return this.lastSample;
    this.busy = true;
    try {
      const [load, mem, fsSize, netAll, procs, gpu] = await Promise.all([
        si.currentLoad().catch(() => null),
        si.mem().catch(() => null),
        si.fsSize().catch(() => []),
        si.networkStats('*').catch(() => []),
        si.processes().catch(() => null),
        this.sampleGpu().catch((err) => ({
          status: 'unsupported',
          mode: 'error',
          reason: err.message,
          devices: this.gpuAdapters.map((a) => ({ name: a.name, util: null, memUsedMB: null, memTotalMB: a.vramMB, tempC: null })),
        })),
      ]);

      const cpu = {
        ...this.staticInfo.cpuModel,
        load: load ? Math.round(load.currentLoad * 10) / 10 : null,
        perCore: load && Array.isArray(load.cpus) ? load.cpus.map((c) => Math.round(c.load * 10) / 10) : [],
      };

      const memTotal = mem ? mem.total : this.staticInfo.memTotal;
      const memUsed = mem ? mem.active || mem.used : null;
      const memory = {
        total: memTotal,
        used: memUsed,
        available: mem ? mem.available : null,
        percent: memUsed != null && memTotal ? Math.round((memUsed / memTotal) * 1000) / 10 : null,
        swapTotal: mem ? mem.swaptotal : null,
        swapUsed: mem ? mem.swapused : null,
      };

      const disks = (fsSize || [])
        .filter((d) => d && d.size > 0)
        .map((d) => ({
          fs: d.fs,
          mount: d.mount,
          type: d.type || '',
          size: d.size,
          used: d.used,
          available: d.available,
          usePercent: typeof d.use === 'number' ? Math.round(d.use * 10) / 10 : Math.round((d.used / d.size) * 1000) / 10,
        }))
        .sort((a, b) => a.mount.localeCompare(b.mount));

      const ifaces = (netAll || []).filter((n) => n && !/loopback/i.test(n.iface || '') && !/isatap|teredo|pseudo/i.test(n.iface || ''));
      const rx = ifaces.reduce((s, n) => s + Math.max(0, Number(n.rx_sec) || 0), 0);
      const tx = ifaces.reduce((s, n) => s + Math.max(0, Number(n.tx_sec) || 0), 0);
      const active = ifaces.filter((n) => (Number(n.rx_sec) || 0) + (Number(n.tx_sec) || 0) > 0).map((n) => n.iface);

      const topProcesses = procs && Array.isArray(procs.list)
        ? procs.list
            .filter((p) => p && p.pid !== 0 && !/^system idle process$/i.test(p.name || ''))
            .map((p) => ({
              pid: p.pid,
              name: p.name,
              cpu: Math.round((Number(p.cpu) || 0) * 10) / 10,
              mem: Math.round((Number(p.mem) || 0) * 10) / 10,
              memRss: p.memRss || 0,
            }))
            .sort((a, b) => b.cpu - a.cpu || b.mem - a.mem)
            .slice(0, 40)
        : [];

      const ts = Date.now();
      const point = {
        t: ts,
        cpu: cpu.load,
        mem: memory.percent,
        gpu: gpu && gpu.devices && gpu.devices[0] && typeof gpu.devices[0].util === 'number' ? gpu.devices[0].util : null,
        rx: Math.round(rx),
        tx: Math.round(tx),
      };
      this.history.push(point);
      if (this.history.length > HISTORY_MAX) this.history.splice(0, this.history.length - HISTORY_MAX);

      const snapshot = {
        ts,
        host: this.staticInfo.host,
        cpu,
        mem: memory,
        gpu,
        disks,
        net: { rx_sec: Math.round(rx), tx_sec: Math.round(tx), activeIfaces: active },
        uptime: os.uptime(),
        processes: {
          all: procs ? procs.all : null,
          running: procs ? procs.running : null,
          top: topProcesses,
        },
        history: this.history.slice(),
      };
      this.lastSample = snapshot;
      return snapshot;
    } finally {
      this.busy = false;
    }
  }

  start(intervalMs = 2000) {
    this.stop();
    const tick = async () => {
      try {
        const s = await this.sample();
        if (s && this.onSample) this.onSample(s);
      } catch (err) {
        console.error('[zero-desk] monitor error:', err.message);
      }
    };
    tick();
    this.timer = setInterval(tick, Math.max(1000, intervalMs || 2000));
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  getLast() {
    return this.lastSample;
  }
}

module.exports = new Monitor();
