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
  schemaVersion: 2,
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
  authEnabled: false,
  authUsername: 'atlas',
  authPassword: '',
  authRateLimit: true,
  allowlist: '',
  adminTokenEnabled: false,
  adminToken: '',
  tlsEnabled: false,
  mdnsEnabled: true,
  mdnsName: 'Atlas Server',
  themeMode: 'dark',
  accent: 'coral',
  language: 'en',
  keepAwake: true,
  batteryGuard: true,
  autoRestartServer: true,
  radioCountry: 'TR',
  totalStarts: 37,
  crashRecoveryCount: 2,
  lastStartAt: Date.now() - 134_000,
  lastCrashAt: Date.now() - 4 * 86400_000,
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


const MOCK_CHANNELS = [
  ['trt1', 'TRT 1', 'TR · National'],
  ['trthaber', 'TRT Haber', 'TR · News'],
  ['trtspor', 'TRT Spor', 'TR · Sports'],
  ['atv', 'ATV', 'TR · National'],
  ['showtv', 'Show TV', 'TR · National'],
  ['star', 'Star TV', 'TR · National'],
  ['nowtv', 'NOW TV', 'TR · National'],
  ['tv8', 'TV8', 'TR · National'],
  ['bnt1', 'BNT 1', 'BG · National'],
  ['bnt4', 'BNT 4', 'BG · Regional'],
  ['novatv', 'Nova TV', 'BG · National'],
  ['btv', 'bTV', 'BG · National'],
  ['aztv', 'AzTV', 'AZ · National'],
  ['idmantv', 'İdman TV', 'AZ · Sports'],
  ['rik1', 'RIK 1', 'CY · National'],
  ['sigma', 'Sigma TV', 'CY · National'],
  ['ntv', 'NTV', 'TR · News'],
  ['cnnturk', 'CNN Türk', 'TR · News'],
  ['haberturk', 'Habertürk', 'TR · News'],
  ['trtbelgesel', 'TRT Belgesel', 'TR · Documentary'],
].map(([id, name, group], index) => ({
  id,
  name,
  group,
  clean_group: group,
  favorite: index === 0 || index === 8,
  hidden: index === 15,
}));

const MOCK_LIVE = {
  config: {
    enabled_builtins: ['freetv_tr', 'freetv_az', 'iptv_org_bg'],
    include_new_channels: true,
    auto_refresh_hours: 12,
    auto_health_check: true,
    custom_sources: [
      { id: 'custom-demo', name: 'News overflow', kind: 'url', url: 'https://example.com/news.m3u', enabled: true },
    ],
    enabled_epg_regions: ['bg', 'az'],
    custom_epg_urls: ['https://example.com/cyprus-guide.xml.gz'],
  },
  stats: { base_channels: 460, extra_channels: 18, extra_backups: 9, total_channels: 478, active_sources: 3 },
  presets: [
    { id: 'freetv_tr', name: 'Free-TV TR', kind: 'builtin', url: 'https://example.com/freetv-tr.m3u8', enabled: true },
    { id: 'freetv_az', name: 'Free-TV AZ', kind: 'builtin', url: 'https://example.com/freetv-az.m3u8', enabled: true },
    ...['tr', 'bg', 'az', 'cy', 'de', 'fr', 'it', 'es', 'gb', 'us', 'nl', 'be', 'gr', 'ro', 'rs', 'ua', 'ru', 'pl', 'cz', 'se', 'no', 'dk', 'fi', 'pt', 'at', 'ch', 'ie', 'ca', 'br', 'ar', 'mx', 'in', 'jp', 'kr', 'au', 'nz'].map((code) => ({
      id: `iptv_org_${code}`,
      name: `iptv-org ${code.toUpperCase()}`,
      kind: 'builtin',
      url: `https://example.com/iptv-org/${code}.m3u`,
      enabled: code === 'tr',
    })),
  ],
  epg_regions: [
    { code: 'tr', label: 'Türkiye', auto: true },
    { code: 'bg', label: 'Bulgaristan', auto: false },
    { code: 'az', label: 'Azerbaycan', auto: false },
    { code: 'cy', label: 'Kıbrıs', auto: false },
  ],
  epg_status: { channels_matched: 214, total_programmes: 18742, last_refresh_at: Math.floor(Date.now() / 1000) - 5400, sources: 3 },
  scheduler: { enabled: true, next_run_at: Math.floor(Date.now() / 1000) + 6 * 3600, refresh_hours: 12 },
  prefs: { total_overrides: 5, hidden_count: 1, favorite_count: 2, renamed_count: 0, pinned_count: 1 },
};

const MOCK_MEDIA = {
  items: [
    { id: 'a1', name: 'Ambient Study.mp3', kind: 'audio', size_bytes: 8_412_331 },
    { id: 'a2', name: 'Live at the Bosphorus.flac', kind: 'audio', size_bytes: 41_882_112 },
    { id: 'v1', name: 'Atlas Demo Reel.mp4', kind: 'video', size_bytes: 188_210_004 },
  ],
  count: 3,
  audio_count: 2,
  video_count: 1,
  total_bytes: 238_504_447,
  extra_dir: '/mnt/media/Music',
  playlist_url: `http://${LAN_IP}:${PORT}/media.m3u`,
};

const MOCK_RADIO = {
  stations: [
    { id: 'r1', name: 'TRT Radyo 1', genre: 'Talk', country: 'TR', codec: 'MP3', enabled: true },
    { id: 'r2', name: 'Power FM', genre: 'Pop', country: 'TR', codec: 'AAC', enabled: true },
    { id: 'r3', name: 'Nova Radio', genre: 'Pop', country: 'BG', codec: 'MP3', enabled: true },
    { id: 'r4', name: 'Radio Cyprus', genre: 'Greek', country: 'CY', codec: 'MP3', enabled: false },
  ],
  count: 4,
  enabled_count: 3,
  playlist_url: `http://${LAN_IP}:${PORT}/radio.m3u`,
  catalog: { country: 'TR', station_count: 4820, refreshed_at: Math.floor(Date.now() / 1000) - 7200 },
};

const MOCK_CLIENTS = {
  clients: [
    { client: 'VLC', ip: LAN_IP, platform: 'Desktop', channel_name: 'TRT 1', channel_id: 'trt1', request_count: 41, bytes_streamed: 812_338_112, active: true, last_seen: Math.floor(Date.now() / 1000) },
    { client: 'Infuse', ip: '192.168.1.40', platform: 'Apple TV', channel_name: 'BNT 1', channel_id: 'bnt1', request_count: 18, bytes_streamed: 402_118_144, active: true, last_seen: Math.floor(Date.now() / 1000) - 4 },
    { client: 'Kodi', ip: '192.168.1.71', platform: 'Android TV', channel_name: 'TRT Spor', channel_id: 'trtspor', request_count: 7, bytes_streamed: 92_774_400, active: false, last_seen: Math.floor(Date.now() / 1000) - 640 },
  ],
  updated_at: Math.floor(Date.now() / 1000),
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function mockLiveResponse() {
  return {
    status: 'ok',
    config: clone(MOCK_LIVE.config),
    stats: clone(MOCK_LIVE.stats),
    presets: clone(MOCK_LIVE.presets),
    epg_regions: clone(MOCK_LIVE.epg_regions),
    epg_status: clone(MOCK_LIVE.epg_status),
    scheduler: clone(MOCK_LIVE.scheduler),
    prefs: clone(MOCK_LIVE.prefs),
  };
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
      network: [
        { name: 'en0', address: LAN_IP, family: 'IPv4', kind: 'wifi' },
        { name: 'tailscale0', address: '100.101.102.103', family: 'IPv4', kind: 'tailscale' },
        { name: 'lo', address: '127.0.0.1', family: 'IPv4', kind: 'localhost' },
      ],
      mdns: { active: settings.mdnsEnabled && state.status === 'running', name: settings.mdnsName, type: '_http._tcp', port: settings.port },
      security: {
        proxy: { active: settings.authEnabled || settings.tlsEnabled || settings.adminTokenEnabled, host: settings.host, port: settings.port, tls: settings.tlsEnabled, requests: 1284, blocked: 3 },
        certificate: settings.tlsEnabled
          ? { exists: true, fingerprint: '5C:8E:91:6A:2F:44:9B:7D:A0:12:38:E4:11:69:C7:52:8D:31:BE:40:52:77:A9:63:04:5F:9E:82:6B:1D:33:AA', subject: 'CN=Atlas Server, O=Atlas', issuer: 'CN=Atlas Server, O=Atlas', validFrom: 'Jan 1 00:00:00 2026 GMT', validTo: 'Jan 1 00:00:00 2036 GMT', expired: false, san: 'DNS:localhost, IP Address:127.0.0.1, IP Address:192.168.1.24', selfSigned: true }
          : { exists: false },
      },
      battery: { percent: 82, charging: false, present: true },
      stats: {
        totalStarts: settings.totalStarts,
        crashRecoveryCount: settings.crashRecoveryCount,
        lastStartAt: settings.lastStartAt,
        lastCrashAt: settings.lastCrashAt,
      },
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

  const extensionState = {
    platform: { os: osMap[detectedOs], arch: 'x64', windowsX64: detectedOs === 'win32' },
    python: { found: true, version: '3.12.4', command: 'python' },
    source: { ready: true, commit: 'ea3a4d7834efef94be0f5637da6e3d503af7d19b', downloadedAt: new Date(Date.now() - 3_600_000).toISOString() },
    catalog: { schemaVersion: '1.0.0', catalogVersion: 13, updatedAt: '2026-12-19T14:48:47Z' },
    repositoryUrl: 'https://github.com/Deniz-1114/atlas-extensions',
    error: '',
    extensions: [{
      id: 'tubehaus',
      name: 'TubeHaus Server (native Windows reduced core)',
      version: '0.2.2',
      description: 'Installable reduced-core TubeHaus v2.10.0 server for per-user native Windows x64 use. Optional helpers stay disabled and independent review is incomplete.',
      projectUrl: 'https://github.com/biolend83/tubehaus',
      license: 'AGPL-3.0',
      status: 'installable',
      target: { os: 'windows', architecture: 'x64', support: 'unverified', verification: 'not-run', versions: ['10', '11'] },
      targetSupported: true,
      targetVerified: false,
      trust: { status: 'proposed', reviewers: [] },
      policy: {
        enabled: true,
        acknowledgementRequired: false,
        confirmationPhrase: null,
        notes: 'The repository owner authorized this TubeHaus-only unverified reduced-core opt-in. Windows 10/11 support and independent review remain incomplete.',
      },
      integrity: true,
      installEnabled: true,
      healthUrl: 'http://127.0.0.1:8086/api/p/health',
      webUrl: 'http://127.0.0.1:8086',
      installed: null,
      running: null,
      updateAvailable: false,
      error: null,
    }],
  };
  const extensionPayload = () => ({ ok: true, data: clone(extensionState) });
  const extensionById = (id) => extensionState.extensions.find((item) => item.id === id);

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

    apiRequest: async (path, method = 'GET', body = null) => {
      const [rawPath, rawQuery = ''] = String(path).split('?');
      const query = new URLSearchParams(rawQuery);
      const verb = String(method || 'GET').toUpperCase();
      if (rawPath === '/live/extra-sources') {
        if (verb === 'GET') return mockLiveResponse();
        if (verb === 'PUT') {
          MOCK_LIVE.config = { ...MOCK_LIVE.config, ...clone(body || {}) };
          return mockLiveResponse();
        }
      }
      if (rawPath.startsWith('/live/extra-sources/') && verb === 'DELETE') {
        const id = decodeURIComponent(rawPath.split('/').pop());
        MOCK_LIVE.config.custom_sources = MOCK_LIVE.config.custom_sources.filter((source) => source.id !== id);
        return { status: 'ok', config: clone(MOCK_LIVE.config) };
      }
      if (rawPath === '/live/reload') return { status: 'ok', stats: clone(MOCK_LIVE.stats) };
      if (rawPath === '/live/health') {
        return {
          summary: { total: 478, checked: 472, ok_count: 448, geo_count: 11, dead_count: 13, running: false, last_checked_at: Math.floor(Date.now() / 1000) - 900 },
          channels: [],
        };
      }
      if (rawPath === '/live/health/check') return { status: 'ok', started: true };
      if (rawPath === '/live/channels') {
        const includeHidden = query.get('include_hidden') === '1';
        return { status: 'ok', channels: clone(MOCK_CHANNELS.filter((channel) => includeHidden || !channel.hidden)) };
      }
      if (rawPath.startsWith('/live/sources/')) {
        const id = decodeURIComponent(rawPath.split('/').pop());
        const channel = MOCK_CHANNELS.find((item) => item.id === id);
        return {
          status: 'ok', id, name: channel?.name || id, preferred: '',
          sources: [
            { label: 'Primary · iptv-org', url: `https://stream.example/${id}/primary.m3u8`, pinned: false },
            { label: 'Backup · broadcaster', url: `https://stream.example/${id}/backup.m3u8`, pinned: false },
          ],
        };
      }
      if (rawPath === '/live/prefs/bulk') {
        const action = body?.action;
        for (const channel of MOCK_CHANNELS) {
          if (action === 'unhide_all') channel.hidden = false;
          if (action === 'reset_all') { channel.hidden = false; channel.favorite = false; delete channel.custom_name; delete channel.custom_group; }
          if (action === 'hide_dead' && ['bnt4', 'sigma'].includes(channel.id)) channel.hidden = true;
          if (action === 'hide_geo' && channel.id === 'aztv') channel.hidden = true;
        }
        return { status: 'ok', affected: 1, summary: clone(MOCK_LIVE.prefs) };
      }
      if (rawPath.startsWith('/live/prefs/')) {
        const id = decodeURIComponent(rawPath.split('/').pop());
        const channel = MOCK_CHANNELS.find((item) => item.id === id);
        if (channel && verb === 'PUT') {
          Object.assign(channel, clone(body || {}));
          if (!body?.custom_name) delete channel.custom_name;
          if (!body?.custom_group) delete channel.custom_group;
          if (!body?.preferred_source) delete channel.preferred_source;
        }
        return { status: 'ok', channel: channel ? clone(channel) : null };
      }
      if (rawPath === '/live/epg/refresh') {
        MOCK_LIVE.epg_status.last_refresh_at = Math.floor(Date.now() / 1000);
        return { status: 'ok', epg_status: clone(MOCK_LIVE.epg_status) };
      }
      if (rawPath === '/media' && verb === 'GET') return clone(MOCK_MEDIA);
      if (rawPath.startsWith('/media/') && verb === 'DELETE') {
        const id = decodeURIComponent(rawPath.split('/').pop());
        MOCK_MEDIA.items = MOCK_MEDIA.items.filter((item) => item.id !== id);
        MOCK_MEDIA.count = MOCK_MEDIA.items.length;
        return { status: 'ok' };
      }
      if (rawPath === '/media/upload') return { status: 'created', item: { id: `m${Date.now()}`, name: 'Imported track.mp3', kind: 'audio', size_bytes: 4_211_002 } };
      if (rawPath === '/radio' && verb === 'GET') return clone(MOCK_RADIO);
      if (rawPath === '/radio' && verb === 'POST') {
        const station = { id: `r${Date.now()}`, enabled: true, ...clone(body || {}) };
        MOCK_RADIO.stations.unshift(station);
        MOCK_RADIO.count = MOCK_RADIO.stations.length;
        MOCK_RADIO.enabled_count = MOCK_RADIO.stations.filter((item) => item.enabled).length;
        return { status: 'ok', station };
      }
      if (rawPath === '/radio/browse') {
        const term = (query.get('q') || '').toLowerCase();
        const pool = [
          { stationuuid: 'rb-1', name: 'BBC Radio 4', country: 'GB', genre: 'Talk', codec: 'AAC', bitrate: 128 },
          { stationuuid: 'rb-2', name: 'FIP', country: 'FR', genre: 'Eclectic', codec: 'MP3', bitrate: 192 },
          { stationuuid: 'rb-3', name: 'Radio Paradise', country: 'US', genre: 'Rock', codec: 'AAC', bitrate: 320 },
          { stationuuid: 'rb-4', name: 'TRT Nağme', country: 'TR', genre: 'Turkish', codec: 'MP3', bitrate: 128 },
        ];
        return { stations: pool.filter((item) => !term || item.name.toLowerCase().includes(term)), count: pool.length, query: { q: term, country: 'TR', tag: '' } };
      }
      if (rawPath === '/radio/catalog/refresh') {
        MOCK_RADIO.catalog.refreshed_at = Math.floor(Date.now() / 1000);
        return { status: 'ok', catalog: clone(MOCK_RADIO.catalog) };
      }
      if (rawPath === '/radio/country') {
        MOCK_RADIO.catalog.country = String(body?.country || 'TR').toUpperCase();
        return { country: MOCK_RADIO.catalog.country, catalog: clone(MOCK_RADIO.catalog) };
      }
      if (rawPath.startsWith('/radio/import/')) {
        const id = decodeURIComponent(rawPath.split('/').pop());
        const station = { id: `r-${id}`, name: `Station ${id}`, country: 'TR', genre: 'Imported', enabled: true };
        MOCK_RADIO.stations.unshift(station);
        return { status: 'created', station };
      }
      if (rawPath.startsWith('/radio/') && verb === 'PUT') {
        const id = decodeURIComponent(rawPath.split('/').pop());
        const station = MOCK_RADIO.stations.find((item) => item.id === id);
        if (station) Object.assign(station, clone(body || {}));
        return { status: 'ok', station: station ? clone(station) : null };
      }
      if (rawPath.startsWith('/radio/') && verb === 'DELETE') {
        const id = decodeURIComponent(rawPath.split('/').pop());
        MOCK_RADIO.stations = MOCK_RADIO.stations.filter((item) => item.id !== id);
        return { status: 'ok' };
      }
      if (rawPath === '/clients') {
        if (verb === 'POST' && query.get('reset') === '1') MOCK_CLIENTS.clients = [];
        return { status: 'ok', clients: clone(MOCK_CLIENTS) };
      }
      if (rawPath === '/ui-prefs') return { theme: settings.themeMode, palette: settings.accent, lang: settings.language };
      if (rawPath === '/health') return clone(HEALTH);
      throw new Error(`Preview mode has no sample data for ${rawPath}.`);
    },
    uploadMedia: async () => {
      MOCK_MEDIA.items.push({ id: `m${Date.now()}`, name: 'Imported track.mp3', kind: 'audio', size_bytes: 5_120_000 });
      MOCK_MEDIA.audio_count += 1;
      MOCK_MEDIA.count += 1;
      return { uploaded: 1 };
    },
    importMediaDir: async () => {
      MOCK_MEDIA.items.push({ id: `m${Date.now()}`, name: 'Linked album track.flac', kind: 'audio', size_bytes: 22_312_004 });
      MOCK_MEDIA.audio_count += 1;
      MOCK_MEDIA.count += 1;
      return { imported: 1, skipped: 0, folder: '/home/deniz/Atlas/media/Imported/Music' };
    },
    importPlaylist: async () => {
      MOCK_LIVE.config.custom_sources.push({ id: `custom-${Date.now()}`, name: 'Imported playlist', kind: 'file', file_name: 'imported.m3u', enabled: true });
      return { imported: true };
    },
    backupExport: async () => ({ saved: true, path: 'atlas-backup.json' }),
    backupRestore: async () => ({ restored: true }),
    generateQr: async () => {
      throw new Error('QR rendering is available in the desktop app.');
    },
    certInfo: async () => snapshot().security.certificate,
    regenerateCert: async () => {
      settings = { ...settings, tlsEnabled: true };
      publishState();
      return snapshot().security.certificate;
    },
    exportCert: async () => ({ saved: true, path: 'atlas-server.crt' }),
    importCert: async () => ({ imported: true, info: snapshot().security.certificate }),
    resetStats: async () => {
      settings = { ...settings, totalStarts: 0, crashRecoveryCount: 0, lastStartAt: null, lastCrashAt: null };
      publishState();
      return snapshot();
    },
    extensions: {
      status: async () => extensionPayload(),
      setup: async () => extensionPayload(),
      install: async ({ id }) => {
        const item = extensionById(id);
        if (item) {
          item.installed = { version: item.version, installedAt: new Date().toISOString(), operation: 'install', mode: 'unverified-owner-opt-in', support: 'unverified', verification: 'not-run', trust: 'proposed' };
          item.running = null;
        }
        return { ok: true, data: { ok: true, installed: item?.installed || null, status: clone(extensionState) } };
      },
      start: async ({ id }) => {
        const item = extensionById(id);
        if (item) item.running = { status: 'running', pid: 4242, startedAt: new Date().toISOString(), health: { ok: true, checkedAt: new Date().toISOString() }, error: null };
        return { ok: true, data: { ok: true, status: clone(extensionState) } };
      },
      stop: async ({ id }) => {
        const item = extensionById(id);
        if (item) item.running = null;
        return { ok: true, data: { ok: true, status: clone(extensionState) } };
      },
      uninstall: async ({ id }) => {
        const item = extensionById(id);
        if (item) { item.installed = null; item.running = null; }
        return { ok: true, data: { ok: true, status: clone(extensionState) } };
      },
      logs: async () => ({ ok: true, data: { running: Boolean(extensionById('tubehaus')?.running), lines: [`[${new Date().toISOString()}] Starting tubehaus (0.2.2)`, `[${new Date().toISOString()}] TubeHaus router listening on 127.0.0.1:8086`, `[${new Date().toISOString()}] Health check passed`], files: [] } }),
      health: async () => ({ ok: true, data: { ok: true, checkedAt: new Date().toISOString() } }),
    },
    quit: async () => true,
  };

  return bridge;
}

export { createPreviewBridge };
