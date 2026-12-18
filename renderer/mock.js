/**
 * Browser preview bridge.
 *
 * The real launcher talks to the Electron main process through `window.atlas`.
 * When renderer/index.html is opened in a normal browser (as it is for the
 * hosted preview) this module provides the same API backed by sample data from
 * a real Atlas Server startup log, so every screen can be exercised.
 */
import { UrlCollector, describeUrlEntry, parseLogLine } from '../shared/logs.js';

const osMap = { win32: 'windows', darwin: 'darwin', linux: 'linux' };
const detectedOs = /Win/i.test(navigator.userAgent)
  ? 'win32'
  : /Mac/i.test(navigator.userAgent)
    ? 'darwin'
    : 'linux';
const dataDir =
  detectedOs === 'win32'
    ? 'C:\\Users\\Deniz\\Atlas'
    : detectedOs === 'darwin'
      ? '/Users/deniz/Atlas'
      : '/home/deniz/Atlas';

const LAN_IP = '192.168.1.24';
const PORT = 8085;
const sep = detectedOs === 'win32' ? '\\' : '/';
const userData =
  detectedOs === 'win32'
    ? 'C:\\Users\\Deniz\\AppData\\Roaming\\Atlas Launcher'
    : detectedOs === 'darwin'
      ? '/Users/deniz/Library/Application Support/Atlas Launcher'
      : '/home/deniz/.config/Atlas Launcher';

const BASE_SETTINGS = {
  schemaVersion: 1,
  setupCompleted: true,
  dataDir,
  host: '0.0.0.0',
  port: PORT,
  multiUser: false,
  publicUrl: '',
  extraArgs: '',
  startServerOnLaunch: true,
  openUiOnReady: false,
  autoUpdateServer: true,
  autoLaunch: false,
  closeToTray: false,
  windowBounds: null,
};

const assetName = `atlas-server-${osMap[detectedOs]}-amd64${detectedOs === 'win32' ? '.exe' : ''}`;

const LATEST = {
  tag: 'v0.1.12',
  version: '0.1.12',
  publishedAt: new Date(Date.now() - 19 * 60 * 60 * 1000).toISOString(),
  releaseUrl: 'https://github.com/Deniz-1114/atlas-server/releases/tag/v0.1.12',
  notes: 'Resolve movie sources using TMDB title variants.',
  assetName,
  size: 15_501_312,
};

const HEALTH = {
  status: 'ok',
  version: '1.2.1',
  tls_enabled: false,
  admin_token_required: false,
  provider_count: 8,
  library_count: 42,
  live_channels_count: 487,
  extra_backups_count: 9,
  extra_channels_count: 18,
  active_extra_sources_count: 2,
  local_media_count: 6,
  radio_stations_count: 31,
  webdav_url: `http://${LAN_IP}:${PORT}/dav/`,
  live_webdav_url: `http://${LAN_IP}:${PORT}/dav/canli_tv/`,
  playlist_url: `http://${LAN_IP}:${PORT}/playlist.m3u`,
  live_playlist_url: `http://${LAN_IP}:${PORT}/live.m3u`,
  media_playlist_url: `http://${LAN_IP}:${PORT}/media.m3u`,
  radio_playlist_url: `http://${LAN_IP}:${PORT}/radio.m3u`,
  epg_url: `http://${LAN_IP}:${PORT}/guide.xml.gz`,
  web_ui_url: `http://${LAN_IP}:${PORT}/`,
  lan: { primary_ip: LAN_IP, primary_url: `http://${LAN_IP}:${PORT}`, all_ips: [LAN_IP] },
  providers: [
    { id: 'dizibak', name: 'DiziBak', dav: `http://${LAN_IP}:${PORT}/dav/DiziBak/` },
    { id: 'dizimom', name: 'DiziMom', dav: `http://${LAN_IP}:${PORT}/dav/DiziMom/` },
    { id: 'filmmodu', name: 'FilmModu', dav: `http://${LAN_IP}:${PORT}/dav/FilmModu/` },
    { id: 'hdfilmcehennemi', name: 'HDFilmCehennemi', dav: `http://${LAN_IP}:${PORT}/dav/HDFilmCehennemi/` },
    { id: 'puhutv', name: 'PuhuTV', dav: `http://${LAN_IP}:${PORT}/dav/PuhuTV/` },
    { id: 'tvdiziler', name: 'TvDiziler', dav: `http://${LAN_IP}:${PORT}/dav/TvDiziler/` },
    { id: 'vidlink', name: 'VidLink', dav: `http://${LAN_IP}:${PORT}/dav/VidLink/` },
    { id: 'yabancidizi', name: 'YabanciDizi', dav: `http://${LAN_IP}:${PORT}/dav/YabanciDizi/` },
  ],
};

function stamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function makeLogs() {
  const start = Date.now() - 134_000;
  const lines = [
    '================================================================',
    'Atlas Server v1.2.1 started on http://127.0.0.1:8085',
    'Web UI (Local):       http://127.0.0.1:8085/',
    `Web UI (LAN/Tablet):  http://${LAN_IP}:8085/`,
    `WebDAV Root (LAN):    http://${LAN_IP}:8085/dav/`,
    `VLC M3U Playlist:     http://${LAN_IP}:8085/playlist.m3u`,
    `Live TV M3U Playlist: http://${LAN_IP}:8085/live.m3u`,
    `Local Media Playlist: http://${LAN_IP}:8085/media.m3u`,
    `Internet Radio M3U:   http://${LAN_IP}:8085/radio.m3u`,
    `XMLTV EPG Guide:      http://${LAN_IP}:8085/guide.xml.gz`,
    'Registered Providers: 8',
    'Library Items Count:  42',
    'Live TV Channels:     487 (base: 460, +18 extra, +9 backup mirrors)',
    '================================================================',
    '[AUTH] Single-user / local mode (no login required, using library.json)',
    '[REQ] GET /api/home -> 200 (14.8ms) Range="" UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64)"',
    '[REQ] GET /stream/movie/550 -> 200 (34.2ms) Range="" UA="Infuse/7.8"',
    '[REQ] GET /live/stream?id=tv:BNT1.bg -> 200 (18.4ms) Range="" UA="VLC/3.0.21"',
    '[REQ] PROPFIND /dav/ -> 207 (6.1ms) Range="" UA="WebDAVFS/3.14"',
    '[INFO] Refreshing live catalog (487 channels)…',
    '[REQ] GET /playlist.m3u -> 200 (3.2ms) Range="" UA="VLC/3.0.21"',
    '[REQ] GET /guide.xml.gz -> 200 (11.7ms) Range="" UA="Threadfin/1.0"',
    '[AUTH] Blocked LAN request from 192.168.1.99 (outside IP allowlist)',
    '[REQ] GET /sub/movie/550/en.vtt -> 200 (2.8ms) Range="" UA="Stremio/4.4"',
  ];

  return lines.map((text, index) => {
    const date = new Date(start + index * 4200);
    const raw = `${stamp(date)} ${text}`;
    const parsed = parseLogLine(raw);
    return {
      seq: index + 1,
      timestamp: parsed.timestamp,
      level: parsed.level,
      text: parsed.text,
      raw,
      source: 'server',
      at: date.getTime(),
    };
  });
}

function createPreviewBridge() {
  const collector = new UrlCollector();
  const logs = makeLogs();
  for (const line of logs) collector.ingestLine(line.raw);
  collector.ingestHealth(HEALTH);

  const listeners = new Set();
  let settings = { ...BASE_SETTINGS };
  let installed = {
    version: '0.1.11',
    tag: 'v0.1.11',
    asset: assetName,
    size: 15_495_680,
    verified: true,
    installedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
    releaseUrl: 'https://github.com/Deniz-1114/atlas-server/releases/tag/v0.1.11',
  };
  let latest = { ...LATEST };
  let pendingRestart = false;
  let download = null;
  let ticker = null;
  let seq = logs.length;

  const state = {
    status: 'running',
    detail: 'Server is online',
    pid: 12480,
    startedAt: Date.now() - 134_000,
    readyAt: Date.now() - 132_000,
    ready: true,
    health: HEALTH,
    healthAt: Date.now(),
    exit: null,
    error: null,
    updateError: null,
    binaryPath: `${userData}${sep}bin${sep}atlas-server${detectedOs === 'win32' ? '.exe' : ''}`,
    binaryVersion: '0.1.11',
    download: null,
  };

  function emit(type, payload) {
    for (const listener of listeners) {
      try {
        listener({ type, payload });
      } catch {
        // Never let one listener break the preview.
      }
    }
  }

  function snapshot() {
    return {
      app: { version: '1.0.0' },
      state: { ...state, download },
      urls: collector.list().map(describeUrlEntry),
      installed,
      latest,
      updateAvailable: latest.version !== installed.version,
      launcherUpdate: null,
      localUrl: `http://127.0.0.1:${settings.port}/`,
      logFile: `${dataDir}${sep}atlas-server.log`,
      logCount: logs.length,
      limits: { logLines: 10_000 },
      settings: { ...settings },
      pendingRestart,
      platform: {
        os: detectedOs,
        arch: 'x64',
        goos: osMap[detectedOs],
        goarch: 'amd64',
        assetName: `atlas-server-${osMap[detectedOs]}-amd64${detectedOs === 'win32' ? '.exe' : ''}`,
        defaultDataDir: dataDir,
        userData,
        binDir: `${userData}${sep}bin`,
        logsDir: `${userData}${sep}logs`,
      },
      versions: { app: '1.0.0', electron: 'Preview', chrome: 'Preview', node: 'Preview' },
      isPackaged: false,
    };
  }

  function publishState() {
    emit('state', snapshot());
  }

  function appendLog(text, source = 'server') {
    const date = new Date();
    const raw = `${stamp(date)} ${text}`;
    const parsed = parseLogLine(raw);
    const entry = {
      seq: ++seq,
      timestamp: parsed.timestamp,
      level: parsed.level,
      text: parsed.text,
      raw,
      source,
      at: date.getTime(),
    };
    logs.push(entry);
    if (logs.length > 10_000) logs.shift();
    collector.ingestLine(raw);
    emit('logs', [entry]);
    return entry;
  }

  function startTicker() {
    stopTicker();
    const samples = [
      '[REQ] GET /api/home -> 200 (9.4ms) Range="" UA="Mozilla/5.0 (Macintosh)"',
      '[REQ] GET /live/stream?id=tv:Nova.bg -> 200 (21.5ms) Range="" UA="Infuse/7.8"',
      '[REQ] GET /stream/series/1399:1:1 -> 200 (41.9ms) Range="bytes=0-" UA="VLC/3.0.21"',
      '[REQ] PROPFIND /dav/DiziBak/ -> 207 (4.8ms) Range="" UA="WebDAVFS/3.14"',
      '[REQ] GET /radio.m3u -> 200 (2.1ms) Range="" UA="VLC/3.0.21"',
      '[INFO] EPG refresh complete (2 feeds, 19,402 programmes)',
    ];
    let index = 0;
    ticker = setInterval(() => {
      if (state.status !== 'running') return;
      appendLog(samples[index % samples.length]);
      index += 1;
      if (index % 3 === 0) publishState();
    }, 6500);
  }

  function stopTicker() {
    if (ticker) clearInterval(ticker);
    ticker = null;
  }

  function simulateDownload({ then }) {
    return new Promise((resolve) => {
      const total = latest.size;
      let percent = 0;
      download = {
        active: true,
        phase: 'download',
        percent: 0,
        received: 0,
        total,
        speed: 5_800_000,
        version: latest.version,
        message: `Downloading ${latest.assetName}`,
      };
      publishState();

      const timer = setInterval(() => {
        percent += 9 + Math.random() * 12;
        if (percent >= 100) {
          percent = 100;
          clearInterval(timer);
          download = {
            active: true,
            phase: 'verify',
            percent: 100,
            received: total,
            total,
            speed: 0,
            version: latest.version,
            message: 'Verifying SHA-256 checksum',
          };
          publishState();
          setTimeout(() => {
            installed = {
              ...installed,
              version: latest.version,
              tag: latest.tag,
              asset: latest.assetName,
              size: latest.size,
              verified: true,
            };
            download = null;
            state.download = null;
            if (then) then();
            publishState();
            resolve();
          }, 650);
          return;
        }
        download = {
          ...download,
          phase: 'download',
          percent,
          received: Math.round((percent / 100) * total),
        };
        publishState();
      }, 220);
    });
  }

  function goOnline(delay = 900) {
    state.status = 'starting';
    state.detail = 'Waiting for the server to come online';
    state.startedAt = Date.now();
    publishState();
    appendLog('[INFO] Launching atlas-server.exe --host 0.0.0.0 --port 8085 …', 'launcher');
    setTimeout(() => {
      state.status = 'running';
      state.detail = 'Server is online';
      state.ready = true;
      state.pid = 12480;
      state.readyAt = Date.now();
      state.health = HEALTH;
      state.healthAt = Date.now();
      state.binaryVersion = installed.version;
      appendLog(`[INFO] Atlas Server ${installed.tag} started on http://127.0.0.1:${PORT}`, 'launcher');
      appendLog('Web UI (Local):       http://127.0.0.1:8085/');
      appendLog(`Web UI (LAN/Tablet):  http://${LAN_IP}:8085/`);
      emit('urls', collector.list().map(describeUrlEntry));
      publishState();
      emit('ready', snapshot());
      startTicker();
    }, delay);
  }

  startTicker();

  const bridge = {
    preview: true,
    native: false,
    platform: detectedOs,
    arch: 'x64',
    getSnapshot: () => snapshot(),
    getLogs: () => logs.slice(),
    onEvent: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    startServer: async () => {
      if (['running', 'starting', 'preparing'].includes(state.status)) return snapshot();
      state.status = 'preparing';
      state.detail = 'Preparing the latest build';
      state.error = null;
      publishState();
      setTimeout(() => goOnline(), 500);
      return snapshot();
    },

    stopServer: async () => {
      stopTicker();
      state.status = 'stopping';
      state.detail = 'Stopping the server';
      publishState();
      appendLog('[INFO] Stopping Atlas Server…', 'launcher');
      setTimeout(() => {
        state.status = 'idle';
        state.detail = 'Server stopped';
        state.ready = false;
        state.pid = null;
        state.health = null;
        state.startedAt = null;
        publishState();
      }, 600);
      return snapshot();
    },

    restartServer: async () => {
      stopTicker();
      state.status = 'stopping';
      publishState();
      setTimeout(() => goOnline(700), 700);
      return snapshot();
    },

    checkServerUpdate: async () => {
      latest = { ...LATEST };
      publishState();
      return snapshot();
    },

    installServerUpdate: async () => {
      const wasRunning = state.status === 'running';
      if (wasRunning) {
        stopTicker();
        state.status = 'stopping';
        state.ready = false;
        publishState();
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
      await simulateDownload({});
      if (wasRunning) goOnline(800);
      return snapshot();
    },

    checkLauncherUpdate: async () => snapshot(),

    completeSetup: async (payload) => {
      settings = { ...settings, ...payload, setupCompleted: true };
      pendingRestart = false;
      if (payload.startNow === false) {
        publishState();
        return snapshot();
      }
      state.status = 'preparing';
      state.detail = 'Preparing the latest build';
      publishState();
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (installed.version !== latest.version) {
        await simulateDownload({});
      }
      goOnline(900);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return snapshot();
    },

    saveSettings: async (patch, options = {}) => {
      const runtimeKeys = ['dataDir', 'host', 'port', 'multiUser', 'publicUrl', 'extraArgs'];
      const changed = runtimeKeys.filter(
        (key) => key in patch && String(patch[key]) !== String(settings[key]),
      );
      settings = { ...settings, ...patch };
      if (changed.length && ['running', 'starting'].includes(state.status)) {
        pendingRestart = true;
      }
      if (options.restart && changed.length) {
        pendingRestart = false;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      publishState();
      return snapshot();
    },

    clearLogs: async () => {
      logs.length = 0;
      emit('logs-cleared');
      publishState();
      return true;
    },
    exportLogs: async () => {
      const text = logs.map((entry) => entry.raw).join('\n');
      const blob = new Blob([`${text}\n`], { type: 'text/plain' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'atlas-server.log';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      return { saved: true, path: 'atlas-server.log' };
    },
    revealLogFile: async () => false,
    pickDirectory: async () => null,
    openDataDir: async () => false,
    copyText: async (text) => {
      try {
        await navigator.clipboard.writeText(String(text));
        return true;
      } catch {
        const area = document.createElement('textarea');
        area.value = String(text);
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return ok;
      }
    },
    openExternal: async (url) => {
      window.open(url, '_blank', 'noopener');
      return true;
    },
    checkPort: async (port) => {
      await new Promise((resolve) => setTimeout(resolve, 350));
      if (Number(port) === 3000) {
        return { available: false, error: 'Port 3000 is already in use by another app.' };
      }
      return { available: true };
    },
    quit: async () => true,
  };

  return bridge;
}

export { createPreviewBridge };
