import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { chmod, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import { downloadAsset } from './download.js';
import {
  goarch,
  goos,
  isNewer,
  resolveLauncherUpdate,
  resolveServerDownload,
} from '../../shared/github-release.js';
import { UrlCollector, describeUrlEntry, parseLogLine } from '../../shared/logs.js';
import { securityNeedsProxy } from './config-store.js';
import { SecurityProxy } from './security-proxy.js';

const MAX_LOG_LINES = 10_000;
const RELEASE_CACHE_MS = 90_000;

/** Split a user's extra-arguments string, honouring double and single quotes. */
export function tokenizeArgs(input) {
  const args = [];
  let current = '';
  let quote = null;
  let hasContent = false;

  for (const char of String(input ?? '')) {
    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      hasContent = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (hasContent) {
        args.push(current);
        current = '';
        hasContent = false;
      }
      continue;
    }
    current += char;
    hasContent = true;
  }

  if (hasContent) args.push(current);
  return args;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => (port ? resolve(port) : reject(new Error('Could not reserve a local port'))));
    });
  });
}

function localStamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Owns the Atlas Server child process: installs the latest release binary,
 * streams its output, extracts URLs, polls /health and publishes state changes.
 */
export class ServerManager extends EventEmitter {
  constructor({ paths, configStore, appVersion, resolveRelease = resolveServerDownload }) {
    super();
    this.paths = paths;
    this.configStore = configStore;
    this.appVersion = appVersion;
    this.resolveRelease = resolveRelease;
    this.child = null;
    this.logs = [];
    this.seq = 0;
    this.collector = new UrlCollector();
    this.lastUrlsRevision = 0;
    this.logStream = null;
    this.healthTimer = null;
    this.healthMisses = 0;
    this.intentionalStop = false;
    this.cancelStart = false;
    this.shuttingDown = false;
    this.releaseCache = null;
    this.downloading = false;
    this.launcherUpdate = null;
    this.binaryInfo = this.readManifest();
    this.proxy = new SecurityProxy();
    this.internalPort = null;

    this.state = {
      status: 'idle',
      detail: 'Ready to launch',
      pid: null,
      startedAt: null,
      readyAt: null,
      ready: false,
      health: null,
      healthAt: null,
      exit: null,
      error: null,
      updateError: null,
      binaryPath: this.binaryInfo?.path || null,
      binaryVersion: this.binaryInfo?.version || null,
      download: null,
      proxy: null,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Snapshot                                                           */
  /* ------------------------------------------------------------------ */

  snapshot() {
    return {
      app: { version: this.appVersion },
      state: { ...this.state, health: this.publicHealth() },
      urls: this.describeUrls(),
      installed: this.binaryInfo,
      latest: this.releaseCache?.data
        ? {
            tag: this.releaseCache.data.tag,
            version: this.releaseCache.data.version,
            publishedAt: this.releaseCache.data.publishedAt,
            releaseUrl: this.releaseCache.data.releaseUrl,
            notes: this.releaseCache.data.notes,
            assetName: this.releaseCache.data.asset.name,
            size: this.releaseCache.data.asset.size,
          }
        : null,
      updateAvailable: this.hasUpdate(),
      launcherUpdate: this.launcherUpdate,
      localUrl: this.localUrl(),
      apiAvailable: this.apiAvailable(),
      proxy: this.proxy.status(),
      logFile: this.paths.serverLogFile,
      logCount: this.logs.length,
      limits: { logLines: MAX_LOG_LINES },
    };
  }

  getLogs() {
    return this.logs;
  }

  localUrl() {
    const settings = this.configStore.get();
    const probeHost = settings.host === '0.0.0.0' || settings.host === '::' ? '127.0.0.1' : settings.host;
    const scheme = settings.tlsEnabled ? 'https' : 'http';
    return `${scheme}://${probeHost}:${settings.port}/`;
  }

  apiAvailable() {
    return Boolean(this.child) && ['starting', 'running'].includes(this.state.status);
  }

  apiBase() {
    const port = this.internalPort || this.configStore.get().port;
    return `http://127.0.0.1:${port}`;
  }

  /** Rewrite an internal server URL to the address players actually use. */
  externalizeUrl(raw) {
    const value = String(raw || '');
    const settings = this.configStore.get();
    if (!this.internalPort || this.internalPort === settings.port) return value;
    const scheme = settings.tlsEnabled ? 'https' : 'http';
    return value
      .replace(new RegExp(`:${this.internalPort}(?=/|$|\\?)`, 'g'), `:${settings.port}`)
      .replace(/^http:\/\//i, `${scheme}://`);
  }

  describeUrls() {
    const settings = this.configStore.get();
    const base = this.collector.list().map((entry) => {
      const described = describeUrlEntry(entry);
      return { ...described, url: this.externalizeUrl(described.url) };
    });
    // With the security proxy the child only knows 127.0.0.1, so the startup
    // banner never contains LAN addresses. Mirror each loopback endpoint onto
    // the machine's LAN addresses so phones and TVs still get a usable list.
    if (!this.internalPort || settings.host !== '0.0.0.0') return base;
    const addresses = [];
    for (const entries of Object.values(os.networkInterfaces())) {
      for (const address of entries || []) {
        if (address.internal || address.family !== 'IPv4') continue;
        if (addresses.includes(address.address)) continue;
        addresses.push(address.address);
        if (addresses.length >= 4) break;
      }
      if (addresses.length >= 4) break;
    }
    if (!addresses.length) return base;
    const extra = [];
    for (const entry of base) {
      let parsed;
      try { parsed = new URL(entry.url); } catch { continue; }
      if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname)) continue;
      for (const ip of addresses) {
        const clone = new URL(entry.url);
        clone.hostname = ip;
        extra.push({
          ...entry,
          id: `${entry.id}-lan-${ip}`,
          url: clone.toString(),
          scope: 'lan',
          scopeLabel: 'LAN',
        });
      }
    }
    return [...base, ...extra];
  }

  publicHealth() {
    const health = this.state.health;
    if (!health) return null;
    if (!this.internalPort) return health;
    try {
      const walk = (value) => {
        if (typeof value === 'string') return this.externalizeUrl(value);
        if (Array.isArray(value)) return value.map(walk);
        if (value && typeof value === 'object') {
          return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]));
        }
        return value;
      };
      return walk(health);
    } catch {
      return health;
    }
  }

  hasUpdate() {
    if (!this.releaseCache?.data || !this.binaryInfo) return false;
    return isNewer(this.releaseCache.data.version, this.binaryInfo.version);
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };
    this.emit('state', this.snapshot());
  }

  /* ------------------------------------------------------------------ */
  /* Logs                                                               */
  /* ------------------------------------------------------------------ */

  appendLine(raw, source = 'server') {
    const line = source === 'launcher' && !/^\d{4}\/\d{2}\/\d{2} /.test(raw)
      ? `${localStamp()} ${raw}`
      : raw;
    const parsed = parseLogLine(line);
    const entry = {
      seq: ++this.seq,
      timestamp: parsed.timestamp,
      level: parsed.level,
      text: parsed.text,
      raw: parsed.raw,
      source,
      at: Date.now(),
    };

    this.logs.push(entry);
    if (this.logs.length > MAX_LOG_LINES) {
      this.logs.splice(0, this.logs.length - MAX_LOG_LINES);
    }

    if (this.logStream) {
      this.logStream.write(`${parsed.raw}\n`);
    }

    this.collector.ingestLine(parsed.raw);
    if (this.collector.revision !== this.lastUrlsRevision) {
      this.lastUrlsRevision = this.collector.revision;
      this.emit('urls', this.describeUrls());
    }

    this.emit('log', entry);
  }

  clearLogs() {
    this.logs = [];
    this.emit('logs-cleared');
  }

  openLogStream() {
    mkdirSync(this.paths.logsDir, { recursive: true });
    try {
      if (existsSync(this.paths.serverLogFile) && statSync(this.paths.serverLogFile).size > 8 * 1024 * 1024) {
        rmSync(`${this.paths.serverLogFile}.1`, { force: true });
        renameSync(this.paths.serverLogFile, `${this.paths.serverLogFile}.1`);
      }
    } catch {
      // Rotation is best effort.
    }
    this.logStream = createWriteStream(this.paths.serverLogFile, { flags: 'a' });
  }

  closeLogStream() {
    if (this.logStream) {
      this.logStream.end();
      this.logStream = null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Release management                                                 */
  /* ------------------------------------------------------------------ */

  readManifest() {
    try {
      const manifest = JSON.parse(readFileSync(this.paths.manifestFile, 'utf8'));
      if (!manifest?.path || !existsSync(manifest.path)) return null;
      return manifest;
    } catch {
      return null;
    }
  }

  writeManifest(manifest) {
    mkdirSync(this.paths.binDir, { recursive: true });
    writeFileSync(this.paths.manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    this.binaryInfo = manifest;
    this.setState({ binaryPath: manifest.path, binaryVersion: manifest.version });
  }

  async refreshRelease({ force = false } = {}) {
    if (!force && this.releaseCache && Date.now() - this.releaseCache.at < RELEASE_CACHE_MS) {
      return this.releaseCache.data;
    }

    const data = await this.resolveRelease({
      platform: process.platform,
      arch: process.arch,
      fetchImpl: fetch,
    });
    this.releaseCache = { at: Date.now(), data };
    this.setState({ updateError: null });
    this.emit('state', this.snapshot());
    return data;
  }

  progress(payload) {
    const download = { ...this.state.download, ...payload };
    this.setState({ download });
  }

  async ensureBinary({ force = false } = {}) {
    const settings = this.configStore.get();
    let latest = null;

    try {
      latest = await this.refreshRelease({ force });
    } catch (error) {
      const installed = this.readManifest();
      if (installed && existsSync(installed.path)) {
        this.appendLine(
          `[WARN] Could not check GitHub for updates: ${error.message}. Starting the installed build.`,
          'launcher',
        );
        this.setState({ updateError: error.message });
        return installed;
      }
      throw error;
    }

    const installed = this.readManifest();
    const installedExists = Boolean(installed && existsSync(installed.path));
    const needsInstall =
      force ||
      !installedExists ||
      installed.asset !== latest.asset.name ||
      isNewer(latest.version, installed.version);

    if (!needsInstall) {
      this.binaryInfo = installed;
      return installed;
    }

    if (!force && installedExists && !settings.autoUpdateServer) {
      this.binaryInfo = installed;
      this.setState({
        updateError: null,
        binaryPath: installed.path,
        binaryVersion: installed.version,
      });
      return installed;
    }

    const os = goos(process.platform);
    const cpu = goarch(process.arch);
    const ext = os === 'windows' ? '.exe' : '';
    const target = path.join(this.paths.binDir, `atlas-server-${latest.version}-${os}-${cpu}${ext}`);
    const sizeLabel = latest.asset.size ? `${(latest.asset.size / 1024 / 1024).toFixed(1)} MB` : '';

    this.appendLine(
      `[INFO] Downloading Atlas Server ${latest.tag}${sizeLabel ? ` (${sizeLabel})` : ''}…`,
      'launcher',
    );
    if (!latest.checksum) {
      this.appendLine(
        '[WARN] This release does not publish a SHA-256 checksum; the download cannot be verified.',
        'launcher',
      );
    }

    this.progress({
      active: true,
      phase: 'download',
      percent: 0,
      received: 0,
      total: latest.asset.size || 0,
      speed: 0,
      version: latest.version,
      message: `Downloading ${latest.asset.name}`,
    });

    try {
      const result = await downloadAsset(latest.asset.url, target, {
        expectedSha256: latest.checksum,
        onProgress: ({ received, total, percent, bytesPerSecond }) => {
          this.progress({
            active: true,
            phase: latest.checksum && percent === 100 ? 'verify' : 'download',
            received,
            total: total || latest.asset.size || 0,
            percent,
            speed: bytesPerSecond,
            version: latest.version,
            message:
              latest.checksum && percent === 100
                ? 'Verifying SHA-256 checksum'
                : `Downloading ${latest.asset.name}`,
          });
        },
      });

      if (process.platform !== 'win32') await chmod(target, 0o755);

      const manifest = {
        path: target,
        version: latest.version,
        tag: latest.tag,
        asset: latest.asset.name,
        sha256: result.sha256,
        verified: result.verified,
        size: result.bytes,
        installedAt: new Date().toISOString(),
        releaseUrl: latest.releaseUrl,
      };
      this.writeManifest(manifest);
      this.progress({
        active: false,
        phase: 'done',
        percent: 100,
        message: `Atlas Server ${latest.tag} is ready`,
        version: latest.version,
        verified: result.verified,
      });
      this.appendLine(
        `[INFO] Installed Atlas Server ${latest.tag}${result.verified ? ' (SHA-256 verified)' : ''}.`,
        'launcher',
      );

      // Best-effort cleanup of older downloaded builds.
      try {
        for (const file of readdirSync(this.paths.binDir)) {
          if (!file.startsWith('atlas-server-')) continue;
          const full = path.join(this.paths.binDir, file);
          if (full === target) continue;
          const info = await stat(full);
          if (info.isFile()) await rm(full, { force: true });
        }
      } catch {
        // Old binaries are harmless.
      }

      return manifest;
    } catch (error) {
      this.progress({ active: false, phase: 'error', message: error.message });
      this.setState({ updateError: error.message });
      if (installedExists && !force) {
        this.appendLine(
          `[WARN] Update failed (${error.message}). Starting the installed build instead.`,
          'launcher',
        );
        return installed;
      }
      throw error;
    }
  }

  async checkServerUpdate() {
    await this.refreshRelease({ force: true });
    return this.snapshot();
  }

  async checkLauncherUpdate() {
    try {
      this.launcherUpdate = await resolveLauncherUpdate({ currentVersion: this.appVersion });
    } catch {
      this.launcherUpdate = null;
    }
    this.emit('state', this.snapshot());
    return this.launcherUpdate;
  }

  /* ------------------------------------------------------------------ */
  /* Process lifecycle                                                  */
  /* ------------------------------------------------------------------ */

  buildArgs(settings, host = settings.host, port = settings.port) {
    const args = [
      '--host',
      host,
      '--port',
      String(port),
      '--data-dir',
      settings.dataDir,
    ];
    if (settings.multiUser) args.push('--multi-user');
    if (settings.publicUrl) args.push('--public-url', settings.publicUrl);
    args.push(...tokenizeArgs(settings.extraArgs));
    return args;
  }

  async start({ force = false } = {}) {
    if (['preparing', 'starting', 'running', 'stopping'].includes(this.state.status)) {
      return this.snapshot();
    }

    const settings = this.configStore.get();
    this.intentionalStop = false;
    this.cancelStart = false;
    this.collector.clear();
    this.lastUrlsRevision = this.collector.revision;
    this.emit('urls', []);
    this.openLogStream();
    this.appendLine(`[INFO] Atlas Launcher ${this.appVersion} starting Atlas Server…`, 'launcher');
    this.setState({
      status: 'preparing',
      detail: 'Preparing the latest build',
      error: null,
      ready: false,
      health: null,
      healthAt: null,
      exit: null,
      startedAt: null,
      readyAt: null,
      pid: null,
      download: null,
    });

    let binary;
    try {
      await mkdir(settings.dataDir, { recursive: true });
      binary = await this.ensureBinary({ force });
    } catch (error) {
      this.appendLine(`[FATAL] ${error.message}`, 'launcher');
      this.setState({
        status: 'error',
        detail: 'Could not prepare the server',
        error: error.message,
        download: null,
      });
      this.closeLogStream();
      return this.snapshot();
    }

    if (this.cancelStart || this.shuttingDown) {
      this.appendLine('[INFO] Start cancelled before launch.', 'launcher');
      this.setState({ status: 'idle', detail: 'Server stopped', ready: false, health: null });
      this.closeLogStream();
      return this.snapshot();
    }

    let launchHost = settings.host;
    let launchPort = settings.port;
    this.internalPort = null;
    if (securityNeedsProxy(settings)) {
      try {
        const freePort = await findFreePort();
        launchHost = '127.0.0.1';
        launchPort = freePort;
        this.internalPort = freePort;
        await this.proxy.start({
          host: settings.host,
          port: settings.port,
          targetHost: '127.0.0.1',
          targetPort: freePort,
          settings,
          certDir: path.join(this.paths.userData, 'certificates'),
        });
        this.setState({ proxy: this.proxy.status() });
        this.appendLine(
          `[INFO] LAN security proxy listening on ${settings.tlsEnabled ? 'https' : 'http'}://${settings.host}:${settings.port}/`,
          'launcher',
        );
      } catch (error) {
        this.appendLine(`[FATAL] Could not start the LAN security proxy: ${error.message}`, 'launcher');
        this.setState({
          status: 'error',
          detail: 'Could not start the LAN security proxy',
          error: error.message,
          proxy: null,
        });
        this.closeLogStream();
        return this.snapshot();
      }
    }
    const args = this.buildArgs(settings, launchHost, launchPort);
    this.setState({
      status: 'starting',
      detail: 'Waiting for the server to come online',
      binaryPath: binary.path,
      binaryVersion: binary.version,
      startedAt: Date.now(),
    });
    this.appendLine(`[INFO] Launching ${path.basename(binary.path)} ${args.join(' ')}`, 'launcher');

    let child;
    try {
      child = spawn(binary.path, args, {
        cwd: settings.dataDir,
        env: { ...process.env, ATLAS_DATA_DIR: settings.dataDir },
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      this.appendLine(`[FATAL] Could not launch the server: ${error.message}`, 'launcher');
      this.setState({ status: 'error', detail: 'Launch failed', error: error.message });
      this.closeLogStream();
      return this.snapshot();
    }

    this.child = child;
    this.setState({ pid: child.pid ?? null });

    const pump = (stream) => {
      let buffer = '';
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => {
        buffer += chunk;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) this.appendLine(line);
      });
      stream.on('end', () => {
        if (buffer) this.appendLine(buffer);
        buffer = '';
      });
    };
    pump(child.stdout);
    pump(child.stderr);

    child.once('error', (error) => {
      this.appendLine(`[FATAL] ${error.message}`, 'launcher');
      this.proxy.stop().catch(() => {});
      this.internalPort = null;
      this.setState({
        status: 'error',
        detail: 'The server process could not start',
        error: error.message,
        pid: null,
      });
      this.stopHealthLoop();
    });

    child.once('exit', (code, signal) => {
      const wasIntentional = this.intentionalStop || this.state.status === 'stopping';
      this.child = null;
      this.setState({ pid: null, ready: false });
      this.appendLine(
        `[INFO] Server process exited (code ${code ?? 'none'}${signal ? `, signal ${signal}` : ''}).`,
        'launcher',
      );

      if (wasIntentional) {
        this.setState({
          status: 'idle',
          detail: 'Server stopped',
          health: null,
          ready: false,
          readyAt: null,
        });
      } else {
        this.setState({
          status: 'crashed',
          detail: `Server exited unexpectedly (code ${code ?? 'none'})`,
          exit: { code, signal, at: Date.now() },
          health: null,
        });
      }
      this.stopHealthLoop();
      this.closeLogStream();
      this.emit('exit', { code, signal, intentional: wasIntentional });
    });

    this.pollHealth();
    return this.snapshot();
  }

  async stop() {
    const child = this.child;
    this.cancelStart = true;
    this.stopHealthLoop();
    await this.proxy.stop().catch(() => {});
    this.internalPort = null;

    if (!child || child.exitCode !== null) {
      this.child = null;
      this.setState({ status: 'idle', detail: 'Server stopped', pid: null, ready: false, health: null, proxy: null });
      this.closeLogStream();
      return this.snapshot();
    }

    this.intentionalStop = true;
    this.setState({ status: 'stopping', detail: 'Stopping the server' });
    this.appendLine('[INFO] Stopping Atlas Server…', 'launcher');

    const exited = new Promise((resolve) => child.once('exit', resolve));
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // Fall through to the kill timer.
    }

    const timer = setTimeout(() => {
      if (child.exitCode === null) {
        try {
          if (process.platform === 'win32') {
            spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true });
          } else {
            child.kill('SIGKILL');
          }
        } catch {
          // Ignore; exit handler will settle state.
        }
      }
    }, 5000);

    const fallback = new Promise((resolve) => {
      const handle = setTimeout(resolve, 7000);
      handle.unref?.();
    });
    await Promise.race([exited, fallback]);
    clearTimeout(timer);

    if (!this.child) {
      this.setState({ status: 'idle', detail: 'Server stopped', ready: false, health: null });
    }
    return this.snapshot();
  }

  async restart() {
    await this.stop();
    return this.start();
  }

  isActive() {
    return Boolean(this.child) || ['preparing', 'starting', 'running', 'stopping'].includes(this.state.status);
  }

  /* ------------------------------------------------------------------ */
  /* Health                                                             */
  /* ------------------------------------------------------------------ */

  probe(timeout = 1600) {
    const port = this.internalPort || this.configStore.get().port;
    return new Promise((resolve) => {
      const request = http.get(
        {
          hostname: '127.0.0.1',
          port,
          path: '/health',
          timeout,
          headers: { 'User-Agent': 'Atlas-Launcher', Accept: 'application/json' },
        },
        (response) => {
          let body = '';
          response.setEncoding('utf8');
          response.on('data', (chunk) => {
            body += chunk;
            if (body.length > 2_000_000) request.destroy();
          });
          response.on('end', () => {
            if (response.statusCode !== 200) {
              resolve({ ok: false, status: response.statusCode });
              return;
            }
            try {
              resolve({ ok: true, status: 200, data: JSON.parse(body) });
            } catch {
              resolve({ ok: false, status: 200, error: 'invalid_json' });
            }
          });
        },
      );
      request.on('timeout', () => {
        request.destroy();
        resolve({ ok: false, status: 0, error: 'timeout' });
      });
      request.on('error', (error) => resolve({ ok: false, status: 0, error: error.message }));
    });
  }

  pollHealth() {
    this.stopHealthLoop();
    const tick = async () => {
      if (!this.child || !['starting', 'running'].includes(this.state.status)) return;

      const result = await this.probe();
      if (!this.child || !['starting', 'running'].includes(this.state.status)) return;
      if (result.ok) {
        this.healthMisses = 0;
        const wasReady = this.state.ready;
        this.collector.ingestHealth(result.data);
        if (this.collector.revision !== this.lastUrlsRevision) {
          this.lastUrlsRevision = this.collector.revision;
          this.emit('urls', this.describeUrls());
        }

        this.setState({
          status: 'running',
          detail: 'Server is online',
          ready: true,
          health: result.data,
          healthAt: Date.now(),
          readyAt: this.state.readyAt || Date.now(),
          error: null,
          healthStale: false,
        });

        if (!wasReady) {
          this.appendLine('[INFO] Server is online. Endpoints extracted from the log.', 'launcher');
          this.emit('ready', this.snapshot());
        }
        this.healthTimer = setTimeout(tick, 8000);
      } else {
        this.healthMisses += 1;
        if (this.state.ready) {
          this.setState({
            healthStale: true,
            detail:
              this.healthMisses > 2
                ? 'Server is not responding to health checks'
                : this.state.detail,
          });
        }
        this.healthTimer = setTimeout(tick, this.state.ready ? 5000 : 1200);
      }
    };
    this.healthTimer = setTimeout(tick, 600);
  }

  stopHealthLoop() {
    if (this.healthTimer) {
      clearTimeout(this.healthTimer);
      this.healthTimer = null;
    }
  }

  async shutdown() {
    this.shuttingDown = true;
    this.cancelStart = true;
    this.intentionalStop = true;
    if (this.isActive()) await this.stop();
    this.closeLogStream();
  }
}
