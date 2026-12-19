import { CATEGORY_ORDER, URL_CATEGORIES } from '../shared/logs.js';

/* ------------------------------------------------------------------------ */
/* Bridge                                                                    */
/* ------------------------------------------------------------------------ */

let bridge = window.atlas;
let isPreview = false;

if (!bridge) {
  const { createPreviewBridge } = await import('./mock.js');
  bridge = createPreviewBridge();
  isPreview = true;
  document.body.classList.add('is-preview');
}

/* ------------------------------------------------------------------------ */
/* Small helpers                                                            */
/* ------------------------------------------------------------------------ */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);

// Electron wraps renderer-invoked IPC failures with a noisy prefix. Keep the
// server's own message so the UI can explain what actually failed.
function stripIpcError(message) {
  return String(message ?? '')
    .replace(/^Error invoking remote method '[^']+':\s*/, '')
    .replace(/^Error:\s*/, '');
}

function errorMessage(error, fallback = 'Something went wrong.') {
  const raw = typeof error === 'string' ? error : error?.message || '';
  return stripIpcError(raw) || fallback;
}

const ICONS = {
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  link: '<path d="M10 13.8a4.2 4.2 0 0 0 6 .2l2.6-2.6a4.2 4.2 0 0 0-6-6L11.2 6.8"/><path d="M14 10.2a4.2 4.2 0 0 0-6-.2l-2.6 2.6a4.2 4.2 0 0 0 6 6l1.4-1.4"/>',
  terminal: '<path d="M4 6.5h16M4 11.5h10M4 16.5h13M4 21h7"/>',
  settings:
    '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.5 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.5a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 .6 1 1.7 1.7 0 0 0 1.1.4H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.6Z"/>',
  play: '<path d="M8 5.6 18.5 12 8 18.4V5.6Z"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  restart: '<path d="M20 11a8 8 0 1 0-2.4 6.2"/><path d="M20 4.5V11h-6.3"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.4 6.4L3 16"/><path d="M3 12A9 9 0 0 1 18.4 5.6L21 8"/><path d="M21 3.5V8h-4.5M3 20.5V16h4.5"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 11.5 12.5"/><path d="M18 14v4.5a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2H10"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 3.9 5.6 3.9 8.5s-1.3 5.9-3.9 8.5c-2.6-2.6-3.9-5.6-3.9-8.5S9.4 6.1 12 3.5Z"/>',
  server: '<rect x="3.5" y="4" width="17" height="6.5" rx="2"/><rect x="3.5" y="13.5" width="17" height="6.5" rx="2"/><path d="M7 7.2h.01M7 16.8h.01"/>',
  film: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M7 5v14M17 5v14M3.5 9.5h3.5M3.5 14.5h3.5M17 9.5h3.5M17 14.5h3.5"/>',
  tv: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="m8 2.5 4 3.5 4-3.5"/>',
  radio: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 16.2a6 6 0 0 0 0-8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 19.1a10 10 0 0 0 0-14.2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9.5Z"/>',
  download: '<path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 17.5v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/>',
  alert: '<path d="M12 3.8 21 20H3L12 3.8Z"/><path d="M12 9.5v4.2M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 10.8V16M12 8h.01"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevronRight: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
  chevronLeft: '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  trash: '<path d="M4.5 7h15M9.5 3.8h5M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7M10 11v6M14 11v6"/>',
  save: '<path d="M5 4h11l3 3v13H5V4Z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  spark: '<path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18.2l-1.8-5.6L4.7 10.8 10.2 9 12 3.5Z"/><path d="M18.5 16.5 19.3 19l2.5.8-2.5.8-.8 2.5"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.4-2.9 7.6-7 9-4.1-1.4-7-4.6-7-9V6l7-2.5Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  wifi: '<path d="M3.5 9a13 13 0 0 1 17 0M6.5 12.5a8.5 8.5 0 0 1 11 0M9.5 16a4 4 0 0 1 5 0"/><circle cx="12" cy="19" r="1"/>',
  monitor: '<rect x="3" y="4.5" width="18" height="12" rx="2.5"/><path d="M8 20.5h8M12 16.5v4"/>',
  arrowUpRight: '<path d="M7 17 17 7M8.5 7H17v8.5"/>',
  activity: '<path d="M3 12h4l2.5-6 4.5 12 2.5-6H21"/>',
  package: '<path d="m12 3.5 8 4.2v8.6l-8 4.2-8-4.2V7.7l8-4.2Z"/><path d="m4 7.7 8 4.3 8-4.3M12 12v8.5"/>',
  power: '<path d="M12 3.5v8"/><path d="M7 6.3a7.5 7.5 0 1 0 10 0"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  list: '<path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/><path d="M4 6.5h.01M4 12h.01M4 17.5h.01"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="9.5" rx="2.2"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/>',
  key: '<circle cx="8" cy="8" r="4"/><path d="m11 11 8 8M16.5 16.5l2-2M14.5 14.5l2-2"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6.2M17.5 14.4A5.5 5.5 0 0 1 21 19.6"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>',
  qr: '<rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><path d="M14.5 14.5h2v2h-2zM18.5 14.5h2v2M14.5 18.5v2h2M18.5 18.5h2v2"/>',
  database: '<ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/>',
};

const svg = (name, extraClass = '') =>
  `<svg class="${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.link}</svg>`;

const STATUS_META = {
  idle: { label: 'Offline', dot: 'is-idle', pill: 'is-idle' },
  preparing: { label: 'Preparing build', dot: 'is-starting', pill: 'is-starting' },
  starting: { label: 'Starting server', dot: 'is-starting', pill: 'is-starting' },
  running: { label: 'Online', dot: 'is-running', pill: 'is-running' },
  stopping: { label: 'Stopping', dot: 'is-starting', pill: 'is-starting' },
  crashed: { label: 'Stopped unexpectedly', dot: 'is-error', pill: 'is-error' },
  error: { label: 'Needs attention', dot: 'is-error', pill: 'is-error' },
};

const CATEGORY_ICONS = {
  web: 'globe',
  webdav: 'folder',
  'webdav-live': 'tv',
  playlist: 'list',
  live: 'tv',
  media: 'film',
  radio: 'radio',
  epg: 'calendar',
  stremio: 'spark',
  health: 'activity',
  other: 'link',
};

function formatDuration(ms) {
  if (!ms || ms < 0) return '0s';
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest ? `${hours}h ${rest}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

function formatBytes(bytes) {
  if (!bytes || bytes < 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatClock(entry) {
  if (entry.timestamp) {
    const match = entry.timestamp.match(/(\d{2}:\d{2}:\d{2})$/);
    if (match) return match[1];
  }
  if (entry.at) {
    return new Date(entry.at).toLocaleTimeString([], { hour12: false });
  }
  return '';
}

function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return '';
  const tr = typeof currentLanguage === 'function' && currentLanguage() === 'tr';
  if (diff < 60_000) return tr ? 'az önce' : 'just now';
  if (diff < 3_600_000) return tr ? `${Math.floor(diff / 60_000)} dk önce` : `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return tr ? `${Math.floor(diff / 3_600_000)} sa önce` : `${Math.floor(diff / 3_600_000)}h ago`;
  return tr ? `${Math.floor(diff / 86_400_000)} gün önce` : `${Math.floor(diff / 86_400_000)}d ago`;
}

/* ------------------------------------------------------------------------ */
/* State                                                                    */
/* ------------------------------------------------------------------------ */

const state = {
  snapshot: null,
  urlHost: 'all',
  logs: [],
  urls: [],
  view: 'dashboard',
  mountedView: null,
  dashboardKey: '',
  urlsKey: '',
  urlQuery: '',
  urlScope: 'all',
  urlCategory: 'all',
  logQuery: '',
  logLevel: 'all',
  logCategory: 'all',
  autoScroll: true,
  draft: null,
  draftDirty: false,
  saving: false,
  wizard: null,
  busy: false,
  portCheckTimer: null,
  wizardPortTimer: null,
  lastRenderedLogs: [],
  extensions: null,
  extensionsLoading: false,
  extensionsError: '',
  extensionBusy: '',
  extensionLog: null,
};

let renderFrame = null;
let logRenderTimer = null;
let uptimeTimer = null;

/* ------------------------------------------------------------------------ */
/* Toasts & dialogs                                                         */
/* ------------------------------------------------------------------------ */

function toast(message, tone = 'success', timeout = 4200) {
  const root = $('#toast-root');
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast${tone === 'error' ? ' is-error' : tone === 'warn' ? ' is-warn' : ''}`;
  node.innerHTML = `${svg(tone === 'error' ? 'alert' : tone === 'warn' ? 'alert' : 'check')}<div>${esc(stripIpcError(message))}</div>`;
  root.appendChild(node);
  setTimeout(() => {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 220);
  }, timeout);
}

function confirmDialog({ title, message, confirmLabel = 'Confirm', tone = 'primary' }) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    root.innerHTML = `
      <div class="modal-overlay" data-modal-backdrop>
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <h3 id="modal-title">${esc(title)}</h3>
          <p>${esc(message)}</p>
          <div class="modal-actions">
            <button class="btn" data-modal-cancel type="button">Cancel</button>
            <button class="btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}" data-modal-confirm type="button">${esc(confirmLabel)}</button>
          </div>
        </div>
      </div>`;
    const finish = (value) => {
      root.innerHTML = '';
      document.removeEventListener('keydown', onKey);
      resolve(value);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') finish(false);
    };
    document.addEventListener('keydown', onKey);
    $('[data-modal-cancel]', root).addEventListener('click', () => finish(false));
    $('[data-modal-confirm]', root).addEventListener('click', () => finish(true));
    $('[data-modal-backdrop]', root).addEventListener('click', (event) => {
      if (event.target === event.currentTarget) finish(false);
    });
    setTimeout(() => $('[data-modal-confirm]', root)?.focus(), 30);
  });
}

/* ------------------------------------------------------------------------ */
/* Snapshot accessors                                                       */
/* ------------------------------------------------------------------------ */

const snap = () => state.snapshot || {};
const serverState = () => snap().state || { status: 'idle' };
const settings = () => snap().settings || {};
const isRunning = () => serverState().status === 'running';
const isBusy = () => ['preparing', 'starting', 'stopping'].includes(serverState().status);

function uptime() {
  const started = serverState().startedAt;
  return started && isRunning() ? Date.now() - started : 0;
}

function primaryLanUrl() {
  const urls = state.urls || [];
  return (
    urls.find((entry) => entry.scope === 'lan' && entry.category === 'web')?.url ||
    urls.find((entry) => entry.scope === 'lan')?.url ||
    ''
  );
}

function statusMeta() {
  return STATUS_META[serverState().status] || STATUS_META.idle;
}

/* ------------------------------------------------------------------------ */
/* Request throttling                                                       */
/* ------------------------------------------------------------------------ */

function scheduleRender() {
  if (renderFrame) return;
  renderFrame = requestAnimationFrame(() => {
    renderFrame = null;
    render();
  });
}

/* ------------------------------------------------------------------------ */
/* Shell                                                                    */
/* ------------------------------------------------------------------------ */

function updateTitlebar() {
  const meta = statusMeta();
  const dot = $('#titlebar-status .dot');
  if (dot) dot.className = `dot ${meta.dot}`;

  let text = meta.label;
  if (isRunning()) text = `${t('Server online')} · ${formatDuration(uptime())}`;
  const label = $('#titlebar-status-text');
  if (label) label.textContent = text;

  const version = $('#app-version');
  if (version) version.textContent = `v${snap().versions?.app || '1.0.0'}`;

  const preview = $('#preview-chip');
  if (preview) preview.hidden = !isPreview;

  document.title = isRunning() ? 'Atlas Launcher · Online' : `Atlas Launcher · ${meta.label}`;
}

function switchView(view) {
  if (state.view === view) return;
  state.view = view;
  state.mountedView = null;
  state.dashboardKey = '';
  $$('.rail-btn').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.view === view));
  const main = $('#main');
  main.innerHTML = '';
  main.scrollTop = 0;
  render(true);
  $('#main')?.focus({ preventScroll: true });
}

function render(force = false) {
  if (!state.snapshot) return;
  updateTitlebar();

  if (state.view === 'dashboard') renderDashboard(force);
  else if (state.view === 'urls') mountUrls(force);
  else if (state.view === 'logs') mountLogs(force);
  else if (state.view === 'streams') mountStreams(force);
  else if (state.view === 'clients') mountClients(force);
  else if (state.view === 'extensions') mountExtensions(force);
  else if (state.view === 'settings') mountSettings(force);

  if (state.wizard) paintWizardProgress();
}

/* ------------------------------------------------------------------------ */
/* Dashboard                                                                */
/* ------------------------------------------------------------------------ */

function renderDashboard(force = false) {
  const s = serverState();
  const health = s.health || {};
  const urls = state.urls || [];
  const healthCounts = [
    health.library_count,
    health.live_channels_count,
    health.provider_count,
    health.radio_stations_count,
  ].join(',');
  const key = [
    s.status,
    s.ready,
    s.error || '',
    s.detail || '',
    s.exit?.code ?? '',
    healthCounts,
    urls.length,
    snap().updateAvailable,
    snap().pendingRestart,
    snap().latest?.tag || '',
    snap().installed?.version || '',
    s.download?.phase || '',
    Math.round(s.download?.percent || 0),
    settings().host,
    settings().port,
    securityBadges(),
  ].join('|');

  if (!force && state.mountedView === 'dashboard' && state.dashboardKey === key) return;
  state.dashboardKey = key;
  state.mountedView = 'dashboard';

  const meta = statusMeta();
  const running = s.status === 'running';
  const online = running || s.status === 'starting' || s.status === 'preparing';
  const localUrl = snap().localUrl || `http://127.0.0.1:${settings().port}/`;
  const lanUrl = primaryLanUrl();
  const localCount = urls.filter((entry) => entry.scope === 'local').length;
  const lanCount = urls.filter((entry) => entry.scope === 'lan').length;

  const headline =
    s.status === 'running'
      ? 'Atlas Server is running'
      : s.status === 'crashed'
        ? 'Server stopped unexpectedly'
        : s.status === 'error'
          ? 'Server failed to start'
          : s.status === 'starting' || s.status === 'preparing'
            ? 'Starting Atlas Server'
            : s.status === 'stopping'
              ? 'Stopping Atlas Server'
              : 'Atlas Server is stopped';

  const turkish = currentLanguage() === 'tr';
  const endpointCount = urls.length
    ? turkish ? `${urls.length} adres` : `${urls.length} endpoint${urls.length === 1 ? '' : 's'}`
    : turkish ? 'tüm adresler' : 'all endpoints';
  const copy = turkish
    ? s.status === 'running'
      ? settings().host === '0.0.0.0'
        ? `Bu makinede ve yerel ağınızda ${endpointCount} sunuluyor. Web arayüzünü açın veya VLC, Infuse, Kodi ya da Stremio'yu bir adrese yönlendirin.`
        : `Bu bilgisayarda ${endpointCount} sunuluyor. Tablet, TV ve telefonların bağlanması için Ayarlar'dan yerel ağ moduna geçin.`
      : s.status === 'starting' || s.status === 'preparing'
        ? s.download?.active
          ? `${s.download.message || 'En son sürüm indiriliyor'} — ${Math.round(s.download.percent || 0)}%`
          : 'Başlatıcı en yeni derlemeyi hazırlıyor. Sunucu başlangıç bildirimini yazdığı anda adresler görünür.'
        : s.status === 'error'
          ? s.error || 'Sunucu hazırlanırken bir sorun oluştu. Tam hata için kayıtlara bakın.'
          : s.status === 'crashed'
            ? `Çıkış kodu ${s.exit?.code ?? 'bilinmiyor'}. Ne olduğunu görebilmeniz için kayıt tutuldu.`
            : 'Gerekirse en son sürümü indirmek, başlatmak ve yazdığı tüm adresleri toplamak için Atlas Sunucusunu başlatın.'
    : s.status === 'running'
      ? settings().host === '0.0.0.0'
        ? `Serving ${endpointCount} on this machine and your local network. Open the web UI, or point VLC, Infuse, Kodi or Stremio at a URL.`
        : `Serving ${endpointCount} on this computer. Switch to LAN mode in Settings when you want tablets, TVs and phones to connect.`
      : s.status === 'starting' || s.status === 'preparing'
        ? s.download?.active
          ? `${s.download.message || 'Downloading the latest release'} — ${Math.round(s.download.percent || 0)}%`
          : 'The launcher is preparing the newest build. Endpoints appear the moment the server prints its banner.'
        : s.status === 'error'
          ? s.error || 'Something went wrong while preparing the server. Check the logs for the exact error.'
          : s.status === 'crashed'
            ? `Exit code ${s.exit?.code ?? 'unknown'}. The launcher kept the log so you can see what happened.`
            : 'Start Atlas Server to download the latest release if needed, launch it, and collect every endpoint it prints.';

  const banners = [];

  if (snap().updateAvailable && snap().latest) {
    banners.push(`
      <div class="banner">
        ${svg('download')}
        <div class="banner-body">
          <strong>${t('Atlas Server')} ${esc(snap().latest.tag)} ${t('is available')}</strong>
          <span class="banner-sub">${esc(snap().latest.notes?.split('\n')[0] || 'A newer server build was published on GitHub.')}</span>
        </div>
        <div class="banner-actions">
          <button class="btn btn-sm" data-action="open-server-release">Release notes</button>
          <button class="btn btn-sm btn-primary" data-action="install-update">Install</button>
        </div>
      </div>`);
  }

  if (snap().launcherUpdate) {
    banners.push(`
      <div class="banner">
        ${svg('spark')}
        <div class="banner-body">
          <strong>Launcher ${esc(snap().launcherUpdate.version)} is available</strong>
          <span class="banner-sub">Download the newest setup from the releases page.</span>
        </div>
        <div class="banner-actions">
          <button class="btn btn-sm" data-action="open-launcher-release">Open release</button>
        </div>
      </div>`);
  }

  if (snap().pendingRestart) {
    banners.push(`
      <div class="banner is-warn">
        ${svg('alert')}
        <div class="banner-body">
          <strong>Restart required</strong>
          <span class="banner-sub">Runtime settings changed. Restart the server to apply the new host, port or folder.</span>
        </div>
        <div class="banner-actions">
          <button class="btn btn-sm" data-action="restart">Restart now</button>
        </div>
      </div>`);
  }

  if (s.status === 'crashed' || s.status === 'error') {
    banners.push(`
      <div class="banner is-error">
        ${svg('alert')}
        <div class="banner-body">
          <strong>${s.status === 'crashed' ? 'The server exited unexpectedly' : 'The server could not start'}</strong>
          <span class="banner-sub">${esc(s.error || s.detail || 'Open the logs for details.')}</span>
        </div>
        <div class="banner-actions">
          <button class="btn btn-sm" data-action="view-logs">Logs</button>
          <button class="btn btn-sm btn-primary" data-action="start">Try again</button>
        </div>
      </div>`);
  }

  if (s.updateError && s.status !== 'error') {
    banners.push(`
      <div class="banner is-warn">
        ${svg('wifi')}
        <div class="banner-body">
          <strong>Update check failed</strong>
          <span class="banner-sub">${esc(s.updateError)}${snap().installed ? ' The installed build is still usable.' : ''}</span>
        </div>
        <div class="banner-actions">
          <button class="btn btn-sm" data-action="check-update">Retry</button>
        </div>
      </div>`);
  }

  const serverActions = running
    ? `<button class="btn" data-action="stop">${svg('stop')}Stop</button>
       <button class="btn" data-action="restart">${svg('restart')}Restart</button>
       <button class="btn btn-primary" data-action="open-local">${svg('external')}Open web UI</button>`
    : isBusy()
      ? `<button class="btn" disabled><span class="spinner" style="width:14px;height:14px;border-width:2px"></span>${esc(meta.label)}</button>`
      : `<button class="btn btn-primary" data-action="start">${svg('play')}Start server</button>`;

  const endpointRows = urls.slice(0, 5).map((entry) => endpointRow(entry, true)).join('');
  const activity = state.logs.slice(-8);
  const endpointTotal = urls.length || 0;

  const overviewStats = [
    {
      label: 'Server status',
      value: esc(meta.label),
      icon: 'server',
      tone: running ? 'success' : s.status === 'error' || s.status === 'crashed' ? 'error' : 'muted',
      action: running ? 'view-logs' : 'start',
    },
    { label: 'Endpoints', value: endpointTotal || '—', icon: 'link', tone: 'primary', action: 'view-urls' },
    {
      label: 'Library',
      value: health.library_count ?? '—',
      icon: 'film',
      tone: 'gold',
      action: 'view-urls',
    },
    {
      label: 'Live TV',
      value: health.live_channels_count ?? '—',
      icon: 'tv',
      tone: 'sky',
      action: 'view-urls',
    },
    {
      label: 'Providers',
      value: health.provider_count ?? '—',
      icon: 'database',
      tone: 'violet',
      action: 'view-urls',
    },
  ]
    .map(
      (item) => `
      <button class="overview-stat" data-action="${item.action}" type="button">
        <span class="overview-stat-icon is-${item.tone}">${svg(item.icon)}</span>
        <span class="overview-stat-copy">
          <span class="overview-stat-value">${item.value}</span>
          <span class="overview-stat-label">${item.label}</span>
        </span>
      </button>`,
    )
    .join('');

  const serverLinks = `
    <div class="server-link">
      <span class="server-link-icon">${svg('globe')}</span>
      <div class="server-link-body">
        <span class="server-link-label">Web UI · this PC</span>
        <code>${esc(localUrl)}</code>
      </div>
      <button class="icon-btn" data-qr="${esc(localUrl)}" data-qr-label="Web UI · this PC" title="QR code" aria-label="QR code for the local web UI" ${running ? '' : 'disabled'}>${svg('qr')}</button>
      <button class="icon-btn" data-open="${esc(localUrl)}" title="Open web UI" aria-label="Open web UI" ${running ? '' : 'disabled'}>${svg('external')}</button>
    </div>
    ${
      lanUrl
        ? `<div class="server-link">
            <span class="server-link-icon is-sky">${svg('wifi')}</span>
            <div class="server-link-body">
              <span class="server-link-label">Web UI · local network</span>
              <code>${esc(lanUrl)}</code>
            </div>
            <button class="icon-btn" data-qr="${esc(lanUrl)}" data-qr-label="Web UI · local network" title="QR code" aria-label="QR code for the LAN web UI" ${running ? '' : 'disabled'}>${svg('qr')}</button>
            <button class="icon-btn" data-open="${esc(lanUrl)}" title="Open LAN UI" aria-label="Open LAN UI" ${running ? '' : 'disabled'}>${svg('external')}</button>
          </div>`
        : ''
    }`;

  const main = $('#main');
  main.innerHTML = `
    <section class="view" id="dashboard-view">
      ${banners.join('')}
      <div class="view-head">
        <div>
          <p class="eyebrow">Atlas Server</p>
          <h1>Overview</h1>
          <p class="sub">Server status, endpoints and recent activity. Every URL the server prints is collected below.</p>
        </div>
        <div class="head-actions">
          <button class="btn" data-action="check-update">${svg('refresh')}Check for updates</button>
        </div>
      </div>

      <div class="overview-grid">${overviewStats}</div>

      <section class="server-panel">
        <div class="server-panel-body">
          <div class="server-panel-top">
            <span class="status-pill ${meta.pill}"><span class="dot ${meta.dot}"></span>${esc(meta.label)}</span>
            <span class="server-version">Atlas Server${snap().installed?.version ? ` v${esc(snap().installed.version)}` : ''}</span>
          </div>
          <h2>${esc(headline)}</h2>
          <p class="server-copy">${esc(copy)}</p>
          <div class="server-meta">
            <span class="meta-pill">Port ${esc(settings().port)}</span>
            <span class="meta-pill">${settings().host === '0.0.0.0' ? 'Local network' : 'This PC only'}</span>
            ${running ? `<span class="meta-pill is-live"><span class="dot is-running" style="width:5px;height:5px"></span>up ${formatDuration(uptime())}</span>` : ''}
            ${health.local_media_count ? `<span class="meta-pill">${Number(health.local_media_count)} ${t('local files')}</span>` : ''}
            ${health.extra_backups_count ? `<span class="meta-pill">${Number(health.extra_backups_count)} ${t('backup mirrors')}</span>` : ''}
            ${health.active_extra_sources_count ? `<span class="meta-pill">${Number(health.active_extra_sources_count)} ${t('extra playlists')}</span>` : ''}
            ${health.radio_stations_count ? `<span class="meta-pill">${Number(health.radio_stations_count)} ${t('radio stations')}</span>` : ''}
            ${snap().mdns?.active ? `<span class="meta-pill">mDNS · ${esc(snap().mdns.name)}</span>` : ''}
            ${snap().network?.length ? `<span class="meta-pill">${snap().network.length} ${t('interfaces')}</span>` : ''}
          </div>
          <div class="server-actions">${serverActions}</div>
          ${securityBadges() ? `<div class="status-badges">${securityBadges()}</div>` : ''}
        </div>
        <div class="server-links${running ? '' : ' is-idle'}">${serverLinks}</div>
      </section>

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">${svg('link')}Endpoints</h2>
              <p class="panel-sub">Harvested from the startup log and <span class="mono">/health</span></p>
            </div>
            <button class="panel-link" data-action="view-urls">View all ${svg('chevronRight')}</button>
          </div>
          ${
            endpointRows
              ? `<div class="endpoint-list">${endpointRows}</div>`
              : `<div class="panel-empty">${running ? 'Waiting for the startup banner…' : 'Endpoints appear here as soon as the server prints its startup banner.'}</div>`
          }
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">${svg('activity')}Live activity</h2>
              <p class="panel-sub">${state.logs.length} lines buffered</p>
            </div>
            <button class="panel-link" data-action="view-logs">Open logs ${svg('chevronRight')}</button>
          </div>
          ${
            activity.length
              ? `<div class="activity">${activity
                  .map(
                    (entry) => `
                <div class="activity-row" data-action="view-logs">
                  <span class="activity-time">${esc(formatClock(entry))}</span>
                  <span class="activity-text ${entry.level === 'error' ? 'is-error' : entry.level === 'warn' ? 'is-warn' : ''}">${esc(entry.text || ' ')}</span>
                </div>`,
                  )
                  .join('')}</div>`
              : `<div class="panel-empty">No output yet. Start the server to watch it come up.</div>`
          }
        </section>
      </div>
    </section>`;
}

function endpointRow(entry, compact = false) {
  const icon = CATEGORY_ICONS[entry.category] || 'link';
  return `
    <div class="endpoint-row">
      <span class="endpoint-icon" data-cat="${esc(entry.category)}">${svg(icon)}</span>
      <div class="endpoint-body">
        <div class="endpoint-name">${esc(entry.label)}</div>
        <div class="endpoint-url" title="${esc(entry.url)}">${esc(entry.url)}</div>
      </div>
      <div class="actions">
        <button class="icon-btn" data-copy="${esc(entry.url)}" title="Copy URL" aria-label="Copy ${esc(entry.label)} URL">${svg('copy')}</button>
        <button class="icon-btn" data-open="${esc(entry.url)}" title="Open in browser" aria-label="Open ${esc(entry.label)}">${svg('external')}</button>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------------ */
/* URLs                                                                     */
/* ------------------------------------------------------------------------ */

function securityBadges() {
  const current = settings();
  const health = serverState().health || {};
  const badges = [];
  if (current.tlsEnabled || health.tls_enabled) badges.push(['shield', 'HTTPS', 'TLS is terminating in the launcher proxy']);
  if (current.authEnabled) badges.push(['key', 'Password', 'Basic Auth enabled']);
  if (current.adminTokenEnabled || health.admin_token_required) badges.push(['lock', 'Admin token', 'Admin endpoints require a token']);
  if (snap().mdns?.active) badges.push(['wifi', 'mDNS', `Advertised as ${snap().mdns.name}`]);
  if (current.keepAwake) badges.push(['power', 'Awake', 'Sleep is blocked while the server runs']);
  if (!badges.length) return '';
  return badges.map(([icon, label, title]) => `<span class="status-badge" title="${esc(title)}">${svg(icon)}${esc(label)}</span>`).join('');
}

function mountUrls(force = false) {
  if (force || state.mountedView !== 'urls') {
    state.mountedView = 'urls';
    state.urlsKey = '';
    state.urlQuery = '';
    state.urlScope = 'all';
    state.urlCategory = 'all';
    state.urlHost = 'all';
    $('#main').innerHTML = `
      <section class="view" id="urls-view">
        <div class="view-head">
          <div>
            <p class="eyebrow">Everything Atlas serves</p>
            <h1>Endpoints</h1>
            <p class="sub">Every URL the server prints on startup, merged with the live <span class="mono">/health</span> payload and de-duplicated.</p>
          </div>
          <div class="head-actions">
            <button class="btn" data-action="copy-all-urls">${svg('copy')}Copy all</button>
            <button class="btn" data-action="export-urls">${svg('download')}Export .txt</button>
          </div>
        </div>

        <div id="urls-banner"></div>
        <div class="status-badges" id="url-badges"></div>

        <div class="toolbar">
          <div class="search" id="url-search-wrap">
            ${svg('search')}
            <input id="url-search" type="search" placeholder="Search endpoints, categories or URLs…" autocomplete="off" spellcheck="false" aria-label="Search endpoints" />
            <button class="search-clear" id="url-search-clear" aria-label="Clear search">${svg('x')}</button>
          </div>
          <div class="segmented" id="url-scope" role="group" aria-label="Filter by location">
            <button data-scope="all" class="is-active">All</button>
            <button data-scope="local">This PC</button>
            <button data-scope="lan">Network</button>
          </div>
          <select class="select urls-network-select" id="url-network" aria-label="Filter by network interface">
            <option value="all" ${state.urlHost === 'all' ? 'selected' : ''}>All interfaces</option>
            ${networkFilterOptions()}
          </select>
        </div>

        <div class="category-chips" id="url-cats"></div>
        <div class="url-card-list" id="url-list"></div>

        <div class="empty-state" id="url-empty" hidden>
          <div class="empty-icon">${svg('link')}</div>
          <h3 id="url-empty-title">No endpoints yet</h3>
          <p id="url-empty-copy">Start Atlas Server and the launcher will collect every URL from its startup banner.</p>
          <button class="btn btn-primary" data-action="start" id="url-empty-action">Start server</button>
        </div>

        <div class="list-foot">
          <span id="url-foot-count">0 endpoints</span>
          <span class="mono">source: server log + /health</span>
        </div>
      </section>`;

    const search = $('#url-search');
    search.value = state.urlQuery;
    search.addEventListener('input', () => {
      state.urlQuery = search.value;
      $('#url-search-wrap').classList.toggle('has-value', Boolean(search.value));
      applyUrlFilters();
    });
    $('#url-search-clear').addEventListener('click', () => {
      state.urlQuery = '';
      search.value = '';
      $('#url-search-wrap').classList.remove('has-value');
      search.focus();
      applyUrlFilters();
    });
    $('#url-scope').addEventListener('click', (event) => {
      const button = event.target.closest('[data-scope]');
      if (!button) return;
      state.urlScope = button.dataset.scope;
      $$('#url-scope button').forEach((item) =>
        item.classList.toggle('is-active', item === button),
      );
      applyUrlFilters();
    });
    $('#url-network').addEventListener('change', (event) => {
      state.urlHost = event.target.value;
      applyUrlFilters();
    });
    $('#url-cats').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-cat]');
      if (!chip) return;
      state.urlCategory = chip.dataset.cat;
      $$('#url-cats .cat-chip').forEach((item) =>
        item.classList.toggle('is-active', item === chip),
      );
      applyUrlFilters();
    });
  }

  updateUrlView();
}

function updateUrlView() {
  const urls = state.urls || [];
  const running = isRunning();
  const scopeKey = `${urls.map((entry) => `${entry.id}:${entry.label}:${entry.category}:${entry.scope}`).join('|')}|${(snap().network || []).map((item) => `${item.address}:${item.kind}`).join(',')}`;

  const badges = $('#url-badges');
  if (badges) badges.innerHTML = securityBadges();
  const banner = $('#urls-banner');
  if (banner) {
    if (!running) {
      banner.innerHTML = `
        <div class="banner is-warn">
          ${svg('info')}
          <div class="banner-body">
            <strong>Server is offline</strong>
            <span class="banner-sub">${urls.length ? 'These endpoints are from the last run and may not respond until you start Atlas again.' : 'Start the server to populate this list.'}</span>
          </div>
          <div class="banner-actions">
            <button class="btn btn-sm btn-primary" data-action="start">Start server</button>
          </div>
        </div>`;
    } else {
      banner.innerHTML = '';
    }
  }

  if (scopeKey !== state.urlsKey) {
    state.urlsKey = scopeKey;
    renderUrlRows();
    renderCategoryChips();
  }

  applyUrlFilters();
}

function renderCategoryChips() {
  const container = $('#url-cats');
  if (!container) return;
  const urls = state.urls || [];
  const counts = new Map();
  for (const entry of urls) counts.set(entry.category, (counts.get(entry.category) || 0) + 1);

  const chips = [
    `<button class="cat-chip ${state.urlCategory === 'all' ? 'is-active' : ''}" data-cat="all">All <span class="count">${urls.length}</span></button>`,
    ...CATEGORY_ORDER.filter((category) => counts.has(category)).map(
      (category) =>
        `<button class="cat-chip ${state.urlCategory === category ? 'is-active' : ''}" data-cat="${category}">${esc(URL_CATEGORIES[category].label)} <span class="count">${counts.get(category)}</span></button>`,
    ),
  ];
  container.innerHTML = chips.join('');
}

function renderUrlRows() {
  const list = $('#url-list');
  if (!list) return;
  const urls = state.urls || [];

  list.innerHTML = urls
    .map((entry) => {
      const icon = CATEGORY_ICONS[entry.category] || 'link';
      const blob = `${entry.label} ${entry.url} ${entry.description || ''} ${entry.categoryLabel || ''} ${entry.scopeLabel || ''}`.toLowerCase();
      return `
        <article class="url-card" data-scope="${esc(entry.scope)}" data-cat="${esc(entry.category)}" data-kind="${esc(networkKindFor(entry))}" data-host="${esc(urlHost(entry))}" data-search="${esc(blob)}">
          <span class="endpoint-icon" data-cat="${esc(entry.category)}">${svg(icon)}</span>
          <div class="endpoint-body">
            <div class="url-title-row">
              <span class="url-title">${esc(entry.label)}</span>
            </div>
            <div class="url-desc">${esc(entry.description || '')}</div>
            <div class="url-value">${esc(entry.url)}</div>
          </div>
          <div class="actions">
            <button class="icon-btn" data-qr="${esc(entry.url)}" data-qr-label="${esc(entry.label)}" title="Show QR code" aria-label="QR code for ${esc(entry.label)}">${svg('qr')}</button>
            <button class="icon-btn" data-copy="${esc(entry.url)}" title="Copy URL" aria-label="Copy ${esc(entry.label)} URL">${svg('copy')}</button>
            <button class="icon-btn" data-open="${esc(entry.url)}" title="Open" aria-label="Open ${esc(entry.label)}">${svg('external')}</button>
          </div>
        </article>`;
    })
    .join('');
}

function visibleUrls() {
  const query = state.urlQuery.trim().toLowerCase();
  return (state.urls || []).filter((entry) => {
    const inCategory = state.urlCategory === 'all' || entry.category === state.urlCategory;
    const inScope = state.urlScope === 'all' || entry.scope === state.urlScope;
    const haystack = `${entry.label} ${entry.url} ${entry.description || ''} ${entry.categoryLabel || ''} ${entry.scopeLabel || ''}`.toLowerCase();
    return inCategory && inScope && (!query || haystack.includes(query));
  });
}

function applyUrlFilters() {
  const cards = $$('#url-list .url-card');
  const query = state.urlQuery.trim().toLowerCase();
  let visible = 0;

  for (const card of cards) {
    const matchesQuery = !query || card.dataset.search.includes(query);
    const matchesScope = state.urlScope === 'all' || card.dataset.scope === state.urlScope;
    const matchesCategory = state.urlCategory === 'all' || card.dataset.cat === state.urlCategory;
    const matchesHost = state.urlHost === 'all' || card.dataset.host === state.urlHost;
    const show = matchesQuery && matchesScope && matchesCategory && matchesHost;
    card.hidden = !show;
    if (show) visible += 1;
  }

  const total = state.urls.length;
  const empty = $('#url-empty');
  if (empty) {
    empty.hidden = visible > 0;
    const title = $('#url-empty-title');
    const copy = $('#url-empty-copy');
    const action = $('#url-empty-action');
    if (total === 0) {
      title.textContent = 'No endpoints yet';
      copy.textContent =
        'Start Atlas Server and the launcher will collect every URL from its startup banner.';
      action.hidden = false;
      action.textContent = 'Start server';
      action.dataset.action = 'start';
    } else {
      title.textContent = 'Nothing matches those filters';
      copy.textContent = 'Try a different search, or reset to show every endpoint Atlas reported.';
      action.hidden = false;
      action.textContent = 'Reset filters';
      action.dataset.action = 'reset-url-filters';
    }
  }

  const foot = $('#url-foot-count');
  if (foot) {
    foot.textContent =
      total === 0
        ? '0 endpoints'
        : visible === total
          ? `${total} endpoint${total === 1 ? '' : 's'}`
          : `Showing ${visible} of ${total} endpoints`;
  }
}

function resetUrlFilters() {
  state.urlQuery = '';
  state.urlHost = 'all';
  state.urlScope = 'all';
  state.urlCategory = 'all';
  const search = $('#url-search');
  if (search) search.value = '';
  const network = $('#url-network');
  if (network) network.value = 'all';
  $('#url-search-wrap')?.classList.remove('has-value');
  $$('#url-scope button').forEach((item) =>
    item.classList.toggle('is-active', item.dataset.scope === 'all'),
  );
  renderCategoryChips();
  applyUrlFilters();
}

async function copyAllUrls() {
  const urls = visibleUrls();
  if (!urls.length) {
    toast('There are no endpoints to copy yet.', 'warn');
    return;
  }
  const text = urls.map((entry) => `${entry.label}: ${entry.url}`).join('\n');
  await copy(text, `${urls.length} endpoint${urls.length === 1 ? '' : 's'} copied`);
}

function exportUrls() {
  const urls = visibleUrls();
  if (!urls.length) {
    toast('There are no endpoints to export yet.', 'warn');
    return;
  }
  const header = [
    'Atlas Server endpoints',
    `Generated ${new Date().toISOString()}`,
    `Server ${snap().installed?.version || 'unknown'} · ${settings().host}:${settings().port}`,
    '',
  ].join('\n');
  const body = urls.map((entry) => `${entry.label} [${entry.scopeLabel}]\n${entry.url}\n`).join('\n');
  const blob = new Blob([`${header}${body}`], { type: 'text/plain' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'atlas-endpoints.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast(`Exported ${urls.length} endpoints`);
}

/* ------------------------------------------------------------------------ */
/* Logs                                                                     */
/* ------------------------------------------------------------------------ */

function mountLogs(force = false) {
  if (force || state.mountedView !== 'logs') {
    state.mountedView = 'logs';
    $('#main').innerHTML = `
      <section class="view logs-view" id="logs-view">
        <div class="view-head">
          <div>
            <p class="eyebrow">Server output</p>
            <h1>Logs</h1>
            <p class="sub">Stdout and stderr from the running server, streamed live. URLs are harvested from these lines.</p>
          </div>
          <div class="head-actions">
            <button class="btn" data-action="reveal-logs">${svg('folder')}Log file</button>
            <button class="btn" data-action="copy-visible-logs">${svg('copy')}Copy visible</button>
            <button class="btn" data-action="export-logs">${svg('download')}Export .log</button>
            <button class="btn" data-action="clear-logs">${svg('trash')}Clear</button>
          </div>
        </div>

        <div class="logs-toolbar">
          <div class="search" id="log-search-wrap">
            ${svg('search')}
            <input id="log-search" type="search" placeholder="Filter log lines…" autocomplete="off" spellcheck="false" aria-label="Filter log lines" />
            <button class="search-clear" id="log-search-clear" aria-label="Clear filter">${svg('x')}</button>
          </div>
          <div class="segmented" id="log-levels" role="group" aria-label="Filter by level">
            <button data-level="all" class="is-active">All</button>
            <button data-level="info">Info</button>
            <button data-level="warn">Warnings</button>
            <button data-level="error">Errors</button>
          </div>
          <div class="segmented" id="log-categories" role="group" aria-label="Filter by category">
            <button data-category="all" class="is-active">All</button>
            <button data-category="errors">Errors</button>
            <button data-category="live">Live + EPG</button>
            <button data-category="auth">Auth</button>
            <button data-category="schedule">Schedule</button>
          </div>
          <label class="toggle">
            <input type="checkbox" id="log-autoscroll" ${state.autoScroll ? 'checked' : ''} />
            <span class="switch"></span>
            Auto-scroll
          </label>
        </div>

        <div class="log-console" id="log-console" role="log" aria-label="Atlas Server log"></div>
        <div class="log-foot">
          <span id="log-count">0 lines</span>
          <span class="mono truncate" id="log-path" title="${esc(snap().logFile || '')}">${esc(snap().logFile || '')}</span>
        </div>
      </section>`;

    const search = $('#log-search');
    search.value = state.logQuery;
    search.addEventListener('input', () => {
      state.logQuery = search.value;
      $('#log-search-wrap').classList.toggle('has-value', Boolean(search.value));
      scheduleLogRows();
    });
    $('#log-search-clear').addEventListener('click', () => {
      state.logQuery = '';
      search.value = '';
      $('#log-search-wrap').classList.remove('has-value');
      search.focus();
      renderLogRows();
    });
    $('#log-levels').addEventListener('click', (event) => {
      const button = event.target.closest('[data-level]');
      if (!button) return;
      state.logLevel = button.dataset.level;
      $$('#log-levels button').forEach((item) =>
        item.classList.toggle('is-active', item === button),
      );
      renderLogRows();
    });
    $('#log-categories').addEventListener('click', (event) => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      state.logCategory = button.dataset.category;
      $$('#log-categories button').forEach((item) =>
        item.classList.toggle('is-active', item === button),
      );
      renderLogRows();
    });
    $('#log-autoscroll').addEventListener('change', (event) => {
      state.autoScroll = event.target.checked;
      const consoleEl = $('#log-console');
      if (state.autoScroll && consoleEl) consoleEl.scrollTop = consoleEl.scrollHeight;
    });
  }

  renderLogRows();
}

const LOG_CATEGORY_PATTERNS = {
  live: /\b(live|epg|xmltv|m3u|channel|stream|playlist)\b/i,
  auth: /\b(auth|login|password|credential|token|unauthori[sz]ed|forbidden|429)\b|\b401\b|\b403\b/i,
  schedule: /\b(schedul|cron|auto[- ]?refresh|refreshing|background task)\b/i,
};

function filteredLogs() {
  const query = state.logQuery.trim().toLowerCase();
  return state.logs.filter((entry) => {
    if (state.logLevel === 'warn' && entry.level !== 'warn') return false;
    if (state.logLevel === 'error' && entry.level !== 'error') return false;
    if (state.logLevel === 'info' && !['info', 'muted'].includes(entry.level)) return false;
    const text = entry.text || '';
    if (state.logCategory === 'errors' && entry.level !== 'error') return false;
    if (state.logCategory !== 'all' && state.logCategory !== 'errors' && !LOG_CATEGORY_PATTERNS[state.logCategory]?.test(text)) return false;
    if (!query) return true;
    return text.toLowerCase().includes(query);
  });
}

async function copyVisibleLogs() {
  const lines = filteredLogs();
  if (!lines.length) {
    toast('No log lines match the current filters.', 'warn');
    return;
  }
  const text = lines.map((entry) => entry.raw || entry.text || '').join('\n');
  await copy(text, `${lines.length} log line${lines.length === 1 ? '' : 's'} copied`);
}

function logRowElement(entry) {
  const row = document.createElement('div');
  const isRule = /^[=\-*_]{6,}$/.test((entry.text || '').trim());
  row.className = `log-row level-${entry.level}${isRule ? ' is-rule' : ''}`;

  const timeEl = document.createElement('span');
  timeEl.className = 'log-time';
  timeEl.textContent = formatClock(entry);

  const levelEl = document.createElement('span');
  levelEl.className = 'log-level';
  levelEl.textContent =
    entry.level === 'error'
      ? 'ERR'
      : entry.level === 'warn'
        ? 'WARN'
        : entry.level === 'muted'
          ? ''
          : 'INFO';

  const textEl = document.createElement('span');
  textEl.className = 'log-text';
  if (isRule) textEl.textContent = entry.text;
  else textEl.innerHTML = highlight(entry.text || ' ', state.logQuery);

  row.append(timeEl, levelEl, textEl);
  return row;
}

function highlight(text, query) {
  const raw = String(text ?? '');
  const needle = String(query || '').trim();
  if (!needle) return esc(raw);
  const index = raw.toLowerCase().indexOf(needle.toLowerCase());
  if (index === -1) return esc(raw);
  return (
    esc(raw.slice(0, index)) +
    `<mark>${esc(raw.slice(index, index + needle.length))}</mark>` +
    esc(raw.slice(index + needle.length))
  );
}

function renderLogRows() {
  const consoleEl = $('#log-console');
  if (!consoleEl) return;

  const entries = filteredLogs();
  const limited = entries.slice(-2000);

  consoleEl.innerHTML = '';
  if (!limited.length) {
    const empty = document.createElement('div');
    empty.className = 'log-empty';
    empty.innerHTML = state.logs.length
      ? `<div><strong>No lines match this filter.</strong><br />Try clearing the search or switching level.</div>`
      : `<div><div class="spinner" style="margin:0 auto 14px"></div>Waiting for server output…<br /><span style="opacity:.65">Start the server to stream its log here.</span></div>`;
    consoleEl.appendChild(empty);
  } else {
    const fragment = document.createDocumentFragment();
    for (const entry of limited) fragment.appendChild(logRowElement(entry));
    consoleEl.appendChild(fragment);
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  state.lastRenderedLogs = limited;
  updateLogCounts(entries.length, entries.length > limited.length ? limited.length : null);
}

function updateLogCounts(filtered, shown = null) {
  const count = $('#log-count');
  if (!count) return;
  const total = state.logs.length;
  let text = `${total} line${total === 1 ? '' : 's'}`;
  if (filtered !== total) text = `${filtered} matching · ${text}`;
  if (shown) text += ` · showing last ${shown}`;
  count.textContent = text;
}

function scheduleLogRows() {
  if (logRenderTimer) clearTimeout(logRenderTimer);
  logRenderTimer = setTimeout(() => {
    logRenderTimer = null;
    renderLogRows();
  }, 140);
}

function updateDashboardActivity() {
  if (state.view !== 'dashboard') return;
  const container = $('.activity');
  if (!container) return;
  const activity = state.logs.slice(-8);
  container.innerHTML = activity
    .map(
      (entry) => `
        <div class="activity-row" data-action="view-logs">
          <span class="activity-time">${esc(formatClock(entry))}</span>
          <span class="activity-text ${entry.level === 'error' ? 'is-error' : entry.level === 'warn' ? 'is-warn' : ''}">${esc(entry.text || ' ')}</span>
        </div>`,
    )
    .join('');
  const sub = $('.panel-sub', container.closest('.panel'));
  if (sub) sub.textContent = `${state.logs.length} lines buffered`;
}

function appendLogs(entries) {
  if (!entries?.length) return;
  state.logs.push(...entries);
  if (state.logs.length > 10_000) state.logs.splice(0, state.logs.length - 10_000);

  if (state.view === 'dashboard') updateDashboardActivity();
  if (state.view !== 'logs') return;
  if (state.logQuery || state.logLevel !== 'all') {
    scheduleLogRows();
    return;
  }

  const consoleEl = $('#log-console');
  if (!consoleEl) return;
  const empty = $('.log-empty', consoleEl);
  if (empty) empty.remove();

  const atBottom = consoleEl.scrollHeight - consoleEl.scrollTop - consoleEl.clientHeight < 60;
  const fragment = document.createDocumentFragment();
  for (const entry of entries) fragment.appendChild(logRowElement(entry));
  consoleEl.appendChild(fragment);

  while (consoleEl.children.length > 3000) consoleEl.removeChild(consoleEl.firstChild);

  updateLogCounts(state.logs.length);
  if (state.autoScroll && atBottom) consoleEl.scrollTop = consoleEl.scrollHeight;
}

async function clearLogs() {
  try {
    await bridge.clearLogs();
  } catch (error) {
    toast(errorMessage(error, 'Could not clear the log buffer.'), 'error');
    return;
  }
}

async function exportLogs() {
  try {
    const result = await bridge.exportLogs();
    if (result?.saved) toast(result.path ? `Log saved to ${result.path}` : 'Log exported');
  } catch (error) {
    toast(errorMessage(error, 'Could not export the log.'), 'error');
  }
}

/* ------------------------------------------------------------------------ */
/* Settings                                                                 */
/* ------------------------------------------------------------------------ */

function mountSettings(force = false) {
  if (!state.draft) state.draft = { ...settings() };

  if (force || state.mountedView !== 'settings') {
    state.mountedView = 'settings';
    const draft = state.draft;
    $('#main').innerHTML = `
      <section class="view" id="settings-view">
        <div class="view-head">
          <div>
            <p class="eyebrow">Configuration</p>
            <h1>Settings</h1>
            <p class="sub">Runtime options are passed to the server as flags. Launcher options control how Atlas behaves on this computer.</p>
          </div>
        </div>

        <div id="settings-restart-banner"></div>

        <div class="settings-shell">
        <div class="settings-layout">
          <div class="settings-stack">
            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Server build</h2>
                  <p class="hint">The launcher pulls the newest desktop build from the atlas-server releases page and verifies its SHA-256 checksum.</p>
                </div>
              </div>
              <div id="settings-build"></div>
            </section>

            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Runtime</h2>
                  <p class="hint">Where the server stores data and how it listens on the network.</p>
                </div>
              </div>

              <div class="field">
                <label for="set-dataDir">Data folder</label>
                <div class="input-row">
                  <input class="input mono" id="set-dataDir" data-setting="dataDir" value="${esc(draft.dataDir)}" spellcheck="false" />
                  <button class="btn" data-action="pick-data-dir" type="button">Browse</button>
                  <button class="btn" data-action="open-data-dir" type="button" title="Open the data folder">${svg('folder')}</button>
                </div>
                <span class="field-note">Library, watchlist, YouTube history, caches and the multi-user database live here.</span>
              </div>

              <div class="field-grid" style="margin-top:14px">
                <div class="field">
                  <label for="set-port">Port</label>
                  <input class="input mono" id="set-port" data-setting="port" type="number" min="1" max="65535" value="${esc(draft.port)}" />
                  <span class="field-note" id="set-port-note">Used for every endpoint.</span>
                </div>
                <div class="field">
                  <label for="set-host">Network access</label>
                  <select class="select" id="set-host" data-setting="host">
                    <option value="127.0.0.1" ${draft.host === '127.0.0.1' ? 'selected' : ''}>This computer only</option>
                    <option value="0.0.0.0" ${draft.host === '0.0.0.0' ? 'selected' : ''}>Everyone on my network (LAN)</option>
                  </select>
                  <span class="field-note">${
                    draft.host === '0.0.0.0'
                      ? 'Tablets, TVs and players on your Wi-Fi can connect.'
                      : 'Only apps on this machine can connect.'
                  }</span>
                </div>
              </div>

              <div class="field">
                <label for="set-publicUrl">Public URL <span style="color:var(--faint);font-weight:400">(optional)</span></label>
                <input class="input mono" id="set-publicUrl" data-setting="publicUrl" value="${esc(draft.publicUrl)}" placeholder="http://192.168.1.24:8085" spellcheck="false" />
                <span class="field-note">Written into generated .strm files so players on other devices can reach Atlas.</span>
              </div>

              <div class="field">
                <label for="set-extraArgs">Extra server flags <span style="color:var(--faint);font-weight:400">(advanced)</span></label>
                <input class="input mono" id="set-extraArgs" data-setting="extraArgs" value="${esc(draft.extraArgs)}" placeholder="--watchlist /path/watchlist.json" spellcheck="false" />
                <span class="field-note">Appended to the launch command. Leave empty unless you know the flag.</span>
              </div>

              <div class="setting-toggle" style="margin-top:8px">
                <div class="toggle-copy">
                  <div class="toggle-title">Multi-user mode</div>
                  <div class="toggle-desc">Adds accounts, sign-in and per-user libraries using SQLite. Enable it before sharing Atlas on a network.</div>
                </div>
                <label class="toggle">
                  <input type="checkbox" id="set-multiUser" data-setting="multiUser" ${draft.multiUser ? 'checked' : ''} />
                  <span class="switch"></span>
                </label>
              </div>
            </section>

            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Appearance</h2>
                  <p class="hint">Light or dark surface with an accent palette. The choice is mirrored to the server's web UI.</p>
                </div>
              </div>
              <div class="field-grid">
                <div class="field">
                  <label for="set-themeMode">Theme</label>
                  <select class="select" id="set-themeMode" data-setting="themeMode">
                    <option value="dark" ${draft.themeMode !== 'light' ? 'selected' : ''}>Dark</option>
                    <option value="light" ${draft.themeMode === 'light' ? 'selected' : ''}>Light</option>
                  </select>
                </div>
                <div class="field">
                  <label for="set-language">Language</label>
                  <select class="select" id="set-language" data-setting="language">
                    <option value="en" ${draft.language !== 'tr' ? 'selected' : ''}>English</option>
                    <option value="tr" ${draft.language === 'tr' ? 'selected' : ''}>Türkçe</option>
                  </select>
                </div>
              </div>
              <div class="field">
                <label>Accent</label>
                <div class="accent-row">
                  ${[['coral', 'Coral'], ['ocean', 'Ocean'], ['forest', 'Forest'], ['violet', 'Violet']].map(([id, label]) => `<button type="button" class="accent-swatch accent-${id} ${draft.accent === id ? 'is-active' : ''}" data-accent-choice="${id}" title="${label}"><span></span>${label}</button>`).join('')}
                </div>
                <span class="field-note">Palettes come from the Atlas server interface: sandstone, teal, sage and dusk.</span>
              </div>
            </section>

            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Access &amp; security</h2>
                  <p class="hint">The launcher fronts the server with a small reverse proxy, so HTTPS, password sign-in and IP filtering work on desktop too.</p>
                </div>
              </div>
              ${toggleRow('authEnabled', 'Require a username and password', 'Basic Auth for every request that does not originate on this computer.', draft.authEnabled)}
              <div class="field-grid">
                <div class="field">
                  <label for="set-authUsername">Username</label>
                  <input class="input" id="set-authUsername" data-setting="authUsername" value="${esc(draft.authUsername || '')}" spellcheck="false" autocomplete="off" />
                </div>
                <div class="field">
                  <label for="set-authPassword">Password</label>
                  <div class="input-row">
                    <input class="input mono" id="set-authPassword" data-setting="authPassword" type="password" value="${esc(draft.authPassword || '')}" autocomplete="new-password" />
                    <button class="btn" type="button" data-action="reveal-secret" data-target="set-authPassword" title="Show or hide the password">${svg('eye')}</button>
                    <button class="btn" type="button" data-action="generate-password" title="Generate a strong password">${svg('spark')}</button>
                  </div>
                </div>
              </div>
              ${toggleRow('authRateLimit', 'Limit failed sign-ins', 'Ten wrong passwords within five minutes block the address temporarily.', draft.authRateLimit !== false)}
              <div class="field">
                <label for="set-allowlist">LAN allowlist <span style="color:var(--faint);font-weight:400">(optional)</span></label>
                <textarea class="input mono" id="set-allowlist" data-setting="allowlist" rows="2" placeholder="192.168.1.0/24, 10.0.0.5">${esc(draft.allowlist || '')}</textarea>
                <span class="field-note">Comma-separated IPs or CIDR ranges. Requests from this computer always bypass the filter.</span>
              </div>

              ${toggleRow('adminTokenEnabled', 'Admin token', 'Read-only public token plus an admin token for /backup and settings endpoints.', draft.adminTokenEnabled)}
              <div class="field">
                <label for="set-adminToken">Token</label>
                <div class="input-row">
                  <input class="input mono" id="set-adminToken" data-setting="adminToken" type="password" value="${esc(draft.adminToken || '')}" autocomplete="off" />
                  <button class="btn" type="button" data-action="reveal-secret" data-target="set-adminToken" title="Show or hide the token">${svg('eye')}</button>
                  <button class="btn" type="button" data-action="generate-admin-token">${svg('spark')}Generate</button>
                </div>
                <span class="field-note">Send it as <code>X-Atlas-Token</code> or <code>?token=</code>.</span>
              </div>

              ${toggleRow('tlsEnabled', 'HTTPS (TLS)', 'Serve the same port over HTTPS with a self-signed certificate. Players must trust the fingerprint once.', draft.tlsEnabled)}
              <div class="cert-panel" id="settings-cert"><span class="manage-muted">Checking certificate…</span></div>
              <div class="actions" style="flex-wrap:wrap;gap:8px">
                <button class="btn btn-sm" type="button" data-action="cert-regenerate">${svg('refresh')}Regenerate</button>
                <button class="btn btn-sm" type="button" data-action="cert-export">${svg('download')}Export certificate</button>
                <button class="btn btn-sm" type="button" data-action="cert-import">${svg('folder')}Import certificate</button>
              </div>
            </section>

            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Network &amp; services</h2>
                  <p class="hint">Discovery on the local network and power handling while the server runs.</p>
                </div>
              </div>
              ${toggleRow('mdnsEnabled', 'Advertise with mDNS / Zeroconf', 'Publishes the web UI and WebDAV as local services so TVs and players find Atlas automatically.', draft.mdnsEnabled)}
              <div class="field">
                <label for="set-mdnsName">Service name</label>
                <input class="input" id="set-mdnsName" data-setting="mdnsName" value="${esc(draft.mdnsName || 'Atlas Server')}" />
                <span class="field-note">Shown in discovery lists as <code>${esc(draft.mdnsName || 'Atlas Server')}._http._tcp</code>.<span id="settings-mdns-state"></span></span>
              </div>
              ${toggleRow('keepAwake', 'Keep this computer awake', 'Prevents sleep and display blanking while the server is running. Battery guard still releases the lock below 15%.', draft.keepAwake)}
              ${toggleRow('batteryGuard', 'Release the wake lock on low battery', 'When the battery falls below 15% and is not charging, Atlas lets the computer sleep.', draft.batteryGuard !== false)}
              ${toggleRow('autoRestartServer', 'Recover the server automatically', 'After an unexpected exit the launcher retries up to three times with backoff. Manual stops never restart.', draft.autoRestartServer !== false)}
            </section>

            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Backup, automation &amp; stats</h2>
                  <p class="hint">Move the server to another computer, or check how often the launcher had to recover it.</p>
                </div>
              </div>
              <div class="actions" style="flex-wrap:wrap;gap:8px">
                <button class="btn btn-sm" type="button" data-action="backup-export">${svg('download')}Export backup</button>
                <button class="btn btn-sm" type="button" data-action="backup-restore">${svg('folder')}Restore backup</button>
              </div>
              <div class="cert-panel" id="settings-stats"></div>
              <div class="actions" style="flex-wrap:wrap;gap:8px">
                <button class="btn btn-sm" type="button" data-action="reset-stats">${svg('refresh')}Reset counters</button>
              </div>
            </section>

            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Launcher</h2>
                  <p class="hint">How the launcher behaves when it opens and when the window closes.</p>
                </div>
              </div>
              ${toggleRow('startServerOnLaunch', 'Start the server with the launcher', 'Launch Atlas Server automatically when the launcher opens.', draft.startServerOnLaunch)}
              ${toggleRow('openUiOnReady', 'Open the web UI when ready', 'Pop the web UI into your browser once the server comes online.', draft.openUiOnReady)}
              ${toggleRow('autoUpdateServer', 'Keep the server up to date', 'Download newer server releases automatically before starting.', draft.autoUpdateServer)}
              ${toggleRow('autoLaunch', 'Open the launcher at login', 'Start Atlas Launcher when you sign in to this computer.', draft.autoLaunch)}
              ${toggleRow('closeToTray', 'Keep running in the tray', 'Closing the window hides it and keeps the server online.', draft.closeToTray)}
            </section>

            <section class="setting-card">
              <div class="setting-card-head">
                <div>
                  <h2>Maintenance</h2>
                  <p class="hint">Setup, logs and the data folder.</p>
                </div>
              </div>
              <div class="actions" style="flex-wrap:wrap;gap:8px">
                <button class="btn" data-action="open-setup">${svg('spark')}Run setup again</button>
                <button class="btn" data-action="open-data-dir">${svg('folder')}Open data folder</button>
                <button class="btn" data-action="reveal-logs">${svg('terminal')}Show log file</button>
                <button class="btn btn-danger" data-action="quit">${svg('power')}Quit Atlas</button>
              </div>
            </section>
          </div>

          <aside class="settings-aside">
            <div class="aside-card">
              <h3>About</h3>
              <p>A desktop companion for Atlas Server.</p>
              <div class="kv"><span>Launcher</span><span>v${esc(snap().versions?.app || '1.0.0')}</span></div>
              <div class="kv"><span>Server</span><span>${snap().installed?.version ? `v${esc(snap().installed.version)}` : 'not installed'}</span></div>
              <div class="kv"><span>Electron</span><span>${esc(snap().versions?.electron || '—')}</span></div>
              <div class="kv"><span>Platform</span><span>${esc(snap().platform?.os || '—')} · ${esc(snap().platform?.arch || '—')}</span></div>
            </div>

            <div class="aside-card">
              <h3>Links</h3>
              <p>Source, releases and documentation.</p>
              <div class="link-list">
                <button data-open="https://github.com/Deniz-1114/atlas-server">Server repository ${svg('arrowUpRight')}</button>
                <button data-open="https://github.com/Deniz-1114/atlas-launcher">Launcher repository ${svg('arrowUpRight')}</button>
                <button data-open="https://github.com/Deniz-1114/atlas-launcher/releases">Launcher releases ${svg('arrowUpRight')}</button>
                <button data-open="https://github.com/Deniz-1114/atlas-server/releases">Server releases ${svg('arrowUpRight')}</button>
              </div>
            </div>

            <div class="aside-card">
              <h3>Paths</h3>
              <div class="kv"><span>Data</span><span title="${esc(settings().dataDir)}">${esc(settings().dataDir)}</span></div>
              <div class="kv"><span>Binaries</span><span title="${esc(snap().platform?.binDir || snap().platform?.userData || '')}">${esc(snap().platform?.binDir || snap().platform?.userData || '')}</span></div>
              <div class="kv"><span>Log</span><span title="${esc(snap().logFile || '')}">${esc(snap().logFile || '')}</span></div>
            </div>
          </aside>
        </div>
        <div class="save-bar" id="save-bar" hidden>
          <span class="save-copy" id="save-copy"><strong>Unsaved changes</strong></span>
          <div class="save-actions">
            <button class="btn btn-sm" data-action="discard-settings" type="button">Discard</button>
            <button class="btn btn-sm btn-primary" data-action="save-settings" type="button">${svg('save')}Save changes</button>
          </div>
        </div>
        </div>
      </section>`;

    bindSettingsInputs();
    updatePortNoteFor(Number(draft.port));
  }

  updateSettingsDynamic();
  markDirty();
}

function toggleRow(key, title, description, checked) {
  return `
    <div class="setting-toggle">
      <div class="toggle-copy">
        <div class="toggle-title">${esc(title)}</div>
        <div class="toggle-desc">${esc(description)}</div>
      </div>
      <label class="toggle">
        <input type="checkbox" data-setting="${key}" ${checked ? 'checked' : ''} />
        <span class="switch"></span>
      </label>
    </div>`;
}

function bindSettingsInputs() {
  const view = $('#settings-view');
  if (!view) return;
  view.addEventListener('input', onSettingsChange);
  view.addEventListener('change', onSettingsChange);
}

function onSettingsChange(event) {
  const field = event.target.closest('[data-setting]');
  if (!field) return;
  const key = field.dataset.setting;
  if (field.type === 'checkbox') state.draft[key] = field.checked;
  else if (key === 'port') state.draft[key] = field.value === '' ? '' : Number(field.value);
  else state.draft[key] = field.value;

  if (key === 'host') {
    const note = field.parentElement.querySelector('.field-note');
    if (note) {
      note.textContent =
        state.draft.host === '0.0.0.0'
          ? 'Tablets, TVs and players on your Wi-Fi can connect.'
          : 'Only apps on this machine can connect.';
    }
  }
  if (key === 'port') schedulePortCheck();
  markDirty();
  if (['themeMode', 'accent', 'language'].includes(key)) applyAppearance();
}

function draftDirty() {
  const current = settings();
  const draft = state.draft || {};
  const keys = [
    'dataDir',
    'host',
    'port',
    'multiUser',
    'publicUrl',
    'extraArgs',
    'startServerOnLaunch',
    'openUiOnReady',
    'autoUpdateServer',
    'autoLaunch',
    'closeToTray',
    'authEnabled',
    'authUsername',
    'authPassword',
    'authRateLimit',
    'allowlist',
    'adminTokenEnabled',
    'adminToken',
    'tlsEnabled',
    'mdnsEnabled',
    'mdnsName',
    'keepAwake',
    'batteryGuard',
    'autoRestartServer',
    'themeMode',
    'accent',
    'language',
    'radioCountry',
  ];
  return keys.some((key) => {
    if (key === 'port') return Number(draft.port) !== Number(current.port);
    return String(draft[key] ?? '') !== String(current[key] ?? '');
  });
}

function markDirty() {
  state.draftDirty = draftDirty();
  const bar = $('#save-bar');
  if (bar) bar.hidden = !state.draftDirty;
  const copy = $('#save-copy');
  if (copy && state.draftDirty) {
    const current = settings();
    const needsRestart = ['host', 'port', 'dataDir', 'publicUrl', 'extraArgs', 'multiUser', 'authEnabled', 'authUsername', 'authPassword', 'authRateLimit', 'allowlist', 'adminTokenEnabled', 'adminToken', 'tlsEnabled', 'mdnsEnabled', 'mdnsName'].some((key) =>
      key === 'port'
        ? Number(state.draft.port) !== Number(current.port)
        : String(state.draft[key] ?? '') !== String(current[key] ?? ''),
    );
    copy.innerHTML = `<strong>Unsaved changes</strong> · ${
      needsRestart ? 'restart the server to apply runtime edits' : 'launcher preferences apply when saved'
    }`;
  }
}

function collectDraftFromForm() {
  const view = $('#settings-view');
  if (!view) return state.draft;
  for (const field of $$('[data-setting]', view)) {
    const key = field.dataset.setting;
    if (field.type === 'checkbox') state.draft[key] = field.checked;
    else if (key === 'port') state.draft[key] = field.value === '' ? '' : Number(field.value);
    else state.draft[key] = field.value;
  }
  state.draft.dataDir = String(state.draft.dataDir || '').trim();
  state.draft.publicUrl = String(state.draft.publicUrl || '').trim();
  return state.draft;
}

function updateSettingsDynamic() {
  const build = $('#settings-build');
  if (build) {
    const s = serverState();
    const download = s.download;
    const installed = snap().installed;
    const latest = snap().latest;
    const buildKey = [
      installed?.version || '',
      installed?.asset || '',
      installed?.verified || '',
      latest?.tag || '',
      snap().updateAvailable || '',
      download?.active || '',
      download?.phase || '',
      s.status,
    ].join('|');
    const rebuild = state.settingsBuildKey !== buildKey;
    if (rebuild) {
      state.settingsBuildKey = buildKey;
      build.innerHTML = `
      <div class="build-status">
        <div class="build-icon">${svg('package')}</div>
        <div class="build-copy">
          <div class="build-title">${installed ? `Atlas Server v${esc(installed.version)} installed` : 'No server build yet'}</div>
          <div class="build-sub">${installed ? `${esc(installed.asset || '')}${installed.verified ? ' · SHA-256 verified' : ''}${latest ? ` · latest ${esc(latest.tag)}` : ''}` : 'The latest release downloads automatically on first start.'}</div>
        </div>
        ${
          snap().updateAvailable
            ? `<span class="badge badge-lan">update ${esc(latest?.version || '')}</span>`
            : installed
              ? '<span class="badge">current</span>'
              : ''
        }
      </div>
      ${
        download?.active
          ? `<div class="progress"><div class="progress-bar" id="settings-bar" style="width:${Math.round(download.percent || 0)}%"></div></div>
             <div class="progress-meta" id="settings-progress-meta"><span>${esc(download.message || 'Downloading')}</span><span>${Math.round(download.percent || 0)}% · ${formatBytes(download.received)} / ${formatBytes(download.total)}</span></div>`
          : ''
      }
      <div class="actions" style="gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" data-action="check-update">${svg('refresh')}Check for updates</button>
        ${
          snap().updateAvailable
            ? `<button class="btn btn-sm btn-primary" data-action="install-update">${svg('download')}Install v${esc(latest?.version || '')}</button>`
            : ''
        }
        <button class="btn btn-sm" data-action="reinstall">${svg('download')}Reinstall build</button>
        ${
          snap().installed?.releaseUrl
            ? `<button class="btn btn-sm btn-ghost" data-open="${esc(snap().installed.releaseUrl)}">Release notes ${svg('arrowUpRight')}</button>`
            : ''
        }
      </div>`;
    }

    const download2 = serverState().download;
    if (download2?.active) {
      const bar = $('#settings-bar');
      if (bar) bar.style.width = `${Math.round(download2.percent || 0)}%`;
      const meta = $('#settings-progress-meta');
      if (meta) {
        meta.innerHTML = `<span>${esc(download2.message || 'Downloading')}</span><span>${Math.round(download2.percent || 0)}% · ${formatBytes(download2.received)} / ${formatBytes(download2.total)}</span>`;
      }
    }
  }

  const banner = $('#settings-restart-banner');
  if (banner) {
    banner.innerHTML = snap().pendingRestart
      ? `<div class="banner is-warn">${svg('alert')}<div class="banner-body"><strong>Restart required</strong><span class="banner-sub">Host, port, folder or account mode changed. Restart the server to apply it.</span></div><div class="banner-actions"><button class="btn btn-sm" data-action="restart">Restart now</button></div></div>`
      : '';
  }

  paintSecurityPanels();
  if (state.draftDirty) markDirty();
  else if (!state.draftDirty && !state.saving) markDirty();
}

function schedulePortCheck() {
  if (state.portCheckTimer) clearTimeout(state.portCheckTimer);
  const note = $('#set-port-note');
  if (note) {
    note.className = 'field-note';
    note.textContent = 'Checking availability…';
  }
  state.portCheckTimer = setTimeout(() => {
    const port = Number(state.draft?.port);
    updatePortNoteFor(port);
  }, 450);
}

async function updatePortNoteFor(port) {
  const note = $('#set-port-note');
  if (!note) return;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    note.className = 'field-note bad';
    note.textContent = 'Enter a port between 1 and 65535.';
    return;
  }
  try {
    const result = await bridge.checkPort(port);
    if (!result.available) {
      note.className = 'field-note bad';
      note.textContent = result.error || 'That port is unavailable.';
    } else {
      note.className = 'field-note ok';
      note.textContent = `Port ${port} is available.`;
    }
  } catch {
    note.className = 'field-note';
    note.textContent = `Port ${port}`;
  }
}

async function saveSettings() {
  collectDraftFromForm();
  const port = Number(state.draft.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    toast('Enter a port between 1 and 65535.', 'error');
    return;
  }
  if (!String(state.draft.dataDir || '').trim()) {
    toast('Choose a data folder first.', 'error');
    return;
  }

  state.saving = true;
  try {
    const { windowBounds, schemaVersion, setupCompleted, ...runtimeDraft } = state.draft;
    const result = await bridge.saveSettings(runtimeDraft);
    state.snapshot = result;
    state.urls = result.urls || state.urls;
    state.draft = { ...result.settings };
    state.draftDirty = false;
    applyAppearance();
    markDirty();
    updateSettingsDynamic();
    updateTitlebar();
    state.dashboardKey = '';
    toast(result.pendingRestart ? 'Saved — restart the server to apply' : 'Settings saved');
  } catch (error) {
    toast(errorMessage(error, 'Could not save settings.'), 'error');
  } finally {
    state.saving = false;
  }
}

function discardDraft() {
  state.draft = { ...settings() };
  state.draftDirty = false;
  state.mountedView = null;
  $('#main').innerHTML = '';
  render(true);
}

async function pickDataDir() {
  if (isPreview) {
    toast('The folder picker is only available in the desktop app.', 'warn');
    return;
  }
  try {
    const dir = await bridge.pickDirectory();
    if (!dir) return;
    const input = $('#set-dataDir');
    if (input) {
      input.value = dir;
      state.draft.dataDir = dir;
      markDirty();
    }
  } catch (error) {
    toast(errorMessage(error, 'Could not open the folder picker.'), 'error');
  }
}

/* ------------------------------------------------------------------------ */
/* Actions                                                                  */
/* ------------------------------------------------------------------------ */

async function copy(text, message = 'Copied to clipboard') {
  try {
    const ok = await bridge.copyText(text);
    if (ok === false) throw new Error('Clipboard unavailable');
    toast(message);
  } catch {
    toast('Could not copy to the clipboard.', 'error');
  }
}

async function openUrl(url) {
  if (!url) return;
  if (isPreview && /(?:127\.0\.0\.1|localhost|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01]))/.test(url)) {
    toast('Preview mode uses sample endpoints. Open the desktop app to reach them.', 'warn');
    return;
  }
  try {
    await bridge.openExternal(url);
  } catch {
    toast('Could not open that URL.', 'error');
  }
}

async function startServer() {
  if (state.busy) return;
  state.busy = true;
  try {
    const result = await bridge.startServer();
    if (result) applySnapshot(result);
  } catch (error) {
    toast(errorMessage(error, 'The server could not start.'), 'error');
  } finally {
    state.busy = false;
  }
}

async function stopServer() {
  if (state.busy) return;
  state.busy = true;
  try {
    const result = await bridge.stopServer();
    if (result) applySnapshot(result);
  } catch (error) {
    toast(errorMessage(error, 'The server could not stop.'), 'error');
  } finally {
    state.busy = false;
  }
}

async function restartServer() {
  try {
    const result = await bridge.restartServer();
    if (result) applySnapshot(result);
    toast('Restarting Atlas Server…');
  } catch (error) {
    toast(errorMessage(error, 'Restart failed.'), 'error');
  }
}

async function checkForUpdates() {
  try {
    const result = await bridge.checkServerUpdate();
    if (result) applySnapshot(result);
    toast(
      result?.updateAvailable
        ? `Atlas Server ${result.latest.tag} is available`
        : 'Atlas Server is up to date',
    );
  } catch (error) {
    toast(errorMessage(error, 'Could not check for updates.'), 'error');
  }
}

async function installUpdate() {
  const latest = snap().latest;
  const confirmed = await confirmDialog({
    title: latest ? `Install Atlas Server ${latest.tag}?` : 'Reinstall Atlas Server?',
    message: 'The launcher downloads the release, verifies its SHA-256 checksum and restarts the server. Your data folder is untouched.',
    confirmLabel: 'Install & restart',
  });
  if (!confirmed) return;

  toast('Downloading the latest server release…', 'info', 2500);
  try {
    const result = await bridge.installServerUpdate();
    if (result) applySnapshot(result);
    if (result?.state?.status === 'error') {
      toast(result.state.error || 'The update did not finish.', 'error');
    } else {
      toast(`Atlas Server ${result?.installed?.version || 'build'} is installed`);
    }
  } catch (error) {
    toast(errorMessage(error, 'Update failed.'), 'error');
  }
}

async function quitApp() {
  const confirmed = await confirmDialog({
    title: 'Quit Atlas Launcher?',
    message: isRunning()
      ? 'The server stops serving when the launcher quits. Endpoints will be offline until you open it again.'
      : 'The launcher will close.',
    confirmLabel: 'Quit',
    tone: 'danger',
  });
  if (!confirmed) return;
  if (isPreview) {
    toast('Preview mode cannot quit the desktop app.', 'warn');
    return;
  }
  try {
    await bridge.quit();
  } catch {
    /* Closing anyway. */
  }
}

/* ------------------------------------------------------------------------ */
/* Setup wizard                                                             */
/* ------------------------------------------------------------------------ */

const WIZARD_STEPS = [
  {
    title: 'Welcome to Atlas',
    blurb: 'The launcher installs the newest Atlas Server release, verifies its checksum and starts it for you.',
    perks: ['Newest release, straight from GitHub', 'SHA-256 checksum verified', 'Runs locally on this machine'],
  },
  {
    title: 'Choose a data folder',
    blurb: 'Pick where Atlas keeps its database, library and watch history. Your media files stay where they are.',
    perks: ['Survives launcher updates', 'Easy to back up', 'Can live on another drive'],
  },
  {
    title: 'Network access',
    blurb: 'Atlas can serve this computer alone, or every tablet, TV and player on your Wi-Fi.',
    perks: ['Phones and tablets', 'Infuse, VLC, Kodi and Stremio', 'Optional accounts for shared networks'],
  },
  {
    title: 'Startup behaviour',
    blurb: 'Choose how the launcher and the server behave when you open Atlas.',
    perks: ['Start the server automatically', 'Open the web UI when ready', 'Keep running in the system tray'],
  },
  {
    title: 'Review and install',
    blurb: 'The launcher downloads the release, verifies its checksum and starts the server.',
    perks: ['Retail release build', 'Live endpoint list', 'Logs saved locally'],
  },
];

function openWizard({ firstRun = false, step = 0 } = {}) {
  if (state.wizard) return;
  state.wizard = {
    firstRun,
    step,
    draft: { ...settings() },
    installing: false,
    error: null,
    result: null,
    portStatus: null,
  };
  document.body.classList.add('wizard-open');
  renderWizard();

  if (!snap().latest) {
    bridge
      .checkServerUpdate()
      .then((result) => {
        if (result) applySnapshot(result);
        if (state.wizard && state.wizard.step === 0 && !state.wizard.installing) renderWizard();
      })
      .catch(() => {
        if (state.wizard) renderWizard();
      });
  }
}

function closeWizard() {
  if (!state.wizard) return;
  if (state.wizard.firstRun) return;
  state.wizard = null;
  $('#wizard-root').innerHTML = '';
  document.body.classList.remove('wizard-open');
  state.mountedView = null;
  $('#main').innerHTML = '';
  render(true);
}

function renderWizard() {
  const root = $('#wizard-root');
  if (!root || !state.wizard) return;
  const wizard = state.wizard;
  const step = WIZARD_STEPS[wizard.step];
  const latest = snap().latest;
  const installed = snap().installed;

  root.innerHTML = `
    <div class="wizard-overlay" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
      <div class="wizard-card">
        <aside class="wizard-aside">
          <div class="wizard-brand">
            <img class="wizard-logo" src="./assets/atlas-logo.png" alt="" aria-hidden="true" />
            <span class="wizard-brand-title">Atlas</span>
          </div>

          <span class="wizard-stepnum"><strong>${String(wizard.step + 1).padStart(2, '0')}</strong> / 05</span>
          <h2 id="wizard-title">${esc(step.title)}</h2>
          <p>${esc(step.blurb)}</p>
          <ul class="wizard-perks">
            ${step.perks.map((perk) => `<li>${svg('check')}<span>${esc(perk)}</span></li>`).join('')}
          </ul>

          <div class="wizard-aside-foot">
            <span class="dot"></span>
            <span>Atlas Server${latest?.tag ? ` · ${esc(latest.tag)}` : ''}</span>
          </div>
        </aside>

        <div class="wizard-main">
          <div class="wizard-topbar">
            <div class="wizard-progress" aria-hidden="true">
              ${WIZARD_STEPS.map(
                (_item, index) =>
                  `<span class="${index < wizard.step ? 'is-done' : index === wizard.step ? 'is-active' : ''}"></span>`,
              ).join('')}
            </div>
            ${
              wizard.firstRun
                ? ''
                : `<button class="wizard-close" data-wizard="close" aria-label="Close setup">${svg('x')}</button>`
            }
          </div>

          <div class="wizard-scroll">
            ${wizardStepContent(wizard, latest, installed)}
          </div>

          <div class="wizard-footer">
            <div>
              ${
                wizard.firstRun && wizard.step === 0
                  ? `<button class="btn btn-ghost" data-wizard="skip" type="button">Skip setup</button>`
                  : wizard.step > 0 && !wizard.result
                    ? `<button class="btn btn-ghost" data-wizard="back" type="button" ${wizard.installing ? 'disabled' : ''}>${svg('chevronLeft')}Back</button>`
                    : ''
              }
            </div>
            <div class="foot-actions">
              ${
                wizard.step < 4
                  ? `<button class="btn btn-primary" data-wizard="next" type="button">${wizard.step === 0 ? 'Get started' : 'Continue'}${svg('chevronRight')}</button>`
                  : wizard.result
                    ? `<button class="btn" data-wizard="open-ui" type="button">${svg('external')}Open web UI</button>
                       <button class="btn btn-primary" data-wizard="finish" type="button">Open Atlas${svg('chevronRight')}</button>`
                    : `<button class="btn btn-primary" data-wizard="install" type="button" ${wizard.installing ? 'disabled' : ''}>
                        ${wizard.installing ? '<span class="spinner" style="width:14px;height:14px;border-width:2px"></span>Installing…' : `${svg('download')}Install & start`}
                       </button>`
              }
            </div>
          </div>
        </div>
      </div>
    </div>`;

  bindWizardInputs();
}

function wizardStepContent(wizard, latest, installed) {
  const draft = wizard.draft;
  const platform = snap().platform || {};

  if (wizard.step === 0) {
    const releaseLine = latest
      ? `${latest.tag} · ${formatBytes(latest.size)}`
      : snap().installed
        ? `Installed ${snap().installed.version}`
        : 'Will download the latest';
    return `
      <h3>Welcome to Atlas</h3>
      <p class="wizard-lede">This wizard sets up the launcher once. After that, Atlas keeps the server current and turns its startup output into a clean list of links.</p>

      <div class="wizard-info-grid">
        <div class="wizard-info"><div class="k">This machine</div><div class="v">${esc(platform.goos || platform.os || 'desktop')} · ${esc(platform.goarch || platform.arch || '')}</div></div>
        <div class="wizard-info"><div class="k">Server release</div><div class="v">${esc(releaseLine)}</div></div>
        <div class="wizard-info"><div class="k">Checksum</div><div class="v">SHA-256</div></div>
      </div>

      <div class="wizard-note">
        ${svg('info')}
        <div>Every URL the server prints — web UI, WebDAV, M3U playlists, XMLTV guide — appears in the launcher automatically, with copy and open buttons.</div>
      </div>

      ${
        isPreview
          ? `<div class="wizard-note is-warn" style="margin-top:12px">${svg('alert')}<div>You are looking at the browser preview. Installer downloads, folder pickers and real server processes only work in the desktop app.</div></div>`
          : ''
      }`;
  }

  if (wizard.step === 1) {
    return `
      <h3>Where should Atlas live?</h3>
      <p class="wizard-lede">Pick a folder for the server's own files. Your films, series and music are not moved or copied here.</p>

      <div class="field">
        <label for="wiz-dataDir">Data folder</label>
        <div class="input-row">
          <input class="input mono" id="wiz-dataDir" value="${esc(draft.dataDir)}" spellcheck="false" />
          <button class="btn" data-wizard="browse" type="button">Browse</button>
        </div>
        <span class="field-note">library.json, watchlist.json, YouTube history, caches and the SQLite database live here.</span>
      </div>

      <div class="wizard-note" style="margin-top:18px">
        ${svg('folder')}
        <div>A folder you can find again is a folder you can back up. The default is <span class="mono">${esc(platform.defaultDataDir || draft.dataDir)}</span>.</div>
      </div>

      <div class="wizard-info-grid" style="margin-top:16px">
        <div class="wizard-info"><div class="k">Library &amp; watchlist</div><div class="v">JSON files</div></div>
        <div class="wizard-info"><div class="k">Accounts</div><div class="v">anthology.db</div></div>
        <div class="wizard-info"><div class="k">Caches</div><div class="v">EPG · radio · YouTube</div></div>
      </div>`;
  }

  if (wizard.step === 2) {
    return `
      <h3>Who can connect?</h3>
      <p class="wizard-lede">Atlas can stay private to this computer, or open up to your local network for tablets, TVs and media players.</p>

      <div class="wizard-radios">
        <label class="radio-card">
          <input type="radio" name="wiz-host" value="127.0.0.1" ${draft.host !== '0.0.0.0' ? 'checked' : ''} />
          <span class="radio-mark"></span>
          <span>
            <span class="radio-title">Just this computer</span>
            <span class="radio-desc">Safest. Only apps running on this PC can reach Atlas.</span>
          </span>
        </label>
        <label class="radio-card">
          <input type="radio" name="wiz-host" value="0.0.0.0" ${draft.host === '0.0.0.0' ? 'checked' : ''} />
          <span class="radio-mark"></span>
          <span>
            <span class="radio-title">My local network</span>
            <span class="radio-desc">Phones, tablets, TVs and Infuse/VLC on your Wi-Fi can connect.</span>
          </span>
        </label>
      </div>

      <div class="field-grid" style="margin-top:18px">
        <div class="field">
          <label for="wiz-port">Port</label>
          <input class="input mono" id="wiz-port" type="number" min="1" max="65535" value="${esc(draft.port)}" />
          <span class="field-note" id="wiz-port-note">Default is 8085.</span>
        </div>
        <div class="field">
          <label for="wiz-publicUrl">Public URL <span style="color:var(--faint);font-weight:400">(optional)</span></label>
          <input class="input mono" id="wiz-publicUrl" value="${esc(draft.publicUrl)}" placeholder="http://192.168.1.24:8085" spellcheck="false" />
          <span class="field-note">Used inside .strm files for other players.</span>
        </div>
      </div>

      <div id="wiz-lan-note">
        ${
          draft.host === '0.0.0.0'
            ? `<div class="wizard-note is-warn" style="margin-top:16px">${svg('shield')}<div>LAN mode has no password until you enable multi-user accounts. Turn it on if other people share your network.</div></div>`
            : ''
        }
      </div>`;
  }

  if (wizard.step === 3) {
    return `
      <h3>Make it yours</h3>
      <p class="wizard-lede">These can all be changed later in Settings.</p>

      <div class="wizard-toggle-row">
        <div>
          <div class="t-title">Multi-user accounts</div>
          <div class="t-desc">Require sign-in and keep separate libraries per account. Recommended before opening Atlas to a network.</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="wiz-multiUser" ${draft.multiUser ? 'checked' : ''} />
          <span class="switch"></span>
        </label>
      </div>

      <div class="wizard-toggle-row">
        <div>
          <div class="t-title">Start the server with Atlas</div>
          <div class="t-desc">Bring the server online whenever the launcher opens.</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="wiz-startOnLaunch" ${draft.startServerOnLaunch ? 'checked' : ''} />
          <span class="switch"></span>
        </label>
      </div>

      <div class="wizard-toggle-row">
        <div>
          <div class="t-title">Open the web UI when ready</div>
          <div class="t-desc">Send the local web UI straight to your default browser.</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="wiz-openUi" ${draft.openUiOnReady ? 'checked' : ''} />
          <span class="switch"></span>
        </label>
      </div>

      <div class="wizard-toggle-row">
        <div>
          <div class="t-title">Open Atlas at login</div>
          <div class="t-desc">Launch the app automatically when you sign in to this computer.</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="wiz-autoLaunch" ${draft.autoLaunch ? 'checked' : ''} />
          <span class="switch"></span>
        </label>
      </div>

      <div class="wizard-toggle-row">
        <div>
          <div class="t-title">Keep running in the tray</div>
          <div class="t-desc">Closing the window hides Atlas instead of stopping the server.</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="wiz-closeToTray" ${draft.closeToTray ? 'checked' : ''} />
          <span class="switch"></span>
        </label>
      </div>`;
  }

  if (wizard.result) {
    const result = wizard.result;
    const lan = (result.urls || []).find((entry) => entry.scope === 'lan' && entry.category === 'web');
    return `
      <div class="success-hero">
        <div class="success-mark">${svg('check')}</div>
        <h3>Atlas is ready</h3>
        <p>The server is online and the launcher is collecting its endpoints. Open the web UI, or add one of the URLs to a player.</p>
      </div>

      <div class="wizard-summary" style="margin-top:18px">
        <div class="kv"><span>Server</span><span>${esc(result.installed?.tag || result.installed?.version || 'latest')}</span></div>
        <div class="kv"><span>Web UI</span><span title="${esc(result.localUrl || '')}">${esc(result.localUrl || '')}</span></div>
        <div class="kv"><span>LAN URL</span><span title="${esc(lan?.url || '—')}">${esc(lan?.url || 'Not exposed on the network')}</span></div>
        <div class="kv"><span>Endpoints</span><span>${(result.urls || []).length} found</span></div>
      </div>

      <div class="wizard-note">
        ${svg('info')}
        <div>Leave the launcher running to keep the server online. Closing it stops the server unless you enable "Keep running in the tray".</div>
      </div>`;
  }

  const download = serverState().download;
  const percent = Math.round(download?.percent || (wizard.installing ? 0 : 0));
  const phaseTitle = wizard.error
    ? 'Installation hit a snag'
    : download?.message || 'Ready to install';
  const phaseSub = wizard.error
    ? wizard.error
    : download?.total
      ? `${formatBytes(download.received)} of ${formatBytes(download.total)}${download.speed ? ` · ${formatBytes(download.speed)}/s` : ''}`
      : `Release ${latest?.tag || 'latest'} · ${platform.assetName || 'desktop build'}`;


  return `
    <h3>Install Atlas Server</h3>
    <p class="wizard-lede">One last check. The launcher will download the release, verify the checksum and start the server.</p>

    <div class="wizard-summary">
      <div class="kv"><span>Release</span><span>${esc(latest?.tag || snap().installed?.tag || 'latest')}</span></div>
      <div class="kv"><span>Build</span><span>${esc(platform.assetName || 'desktop build')}</span></div>
      <div class="kv"><span>Data folder</span><span title="${esc(draft.dataDir)}">${esc(draft.dataDir)}</span></div>
      <div class="kv"><span>Address</span><span>${draft.host === '0.0.0.0' ? 'Local network' : 'This computer'} · port ${esc(draft.port)}</span></div>
      <div class="kv"><span>Mode</span><span>${draft.multiUser ? 'Multi-user' : 'Single-user'}</span></div>
    </div>

    <div class="install-visual">
      <div class="install-top">
        <div class="install-orb ${wizard.error ? 'is-error' : ''}">${svg(wizard.error ? 'alert' : 'package')}</div>
        <div class="install-copy">
          <div class="install-title" id="wiz-phase-title">${esc(phaseTitle)}</div>
          <div class="install-sub" id="wiz-phase-sub">${esc(phaseSub)}</div>
        </div>
        <div class="install-percent" id="wiz-percent">${percent}%</div>
      </div>
      <div class="progress"><div class="progress-bar" id="wiz-bar" style="width:${percent}%"></div></div>
      <div class="install-steps" id="wiz-steps">${installStepsHtml(wizard, latest, download)}</div>
    </div>

    ${
      wizard.error
        ? `<div class="banner is-error" style="margin-top:16px;margin-bottom:0">${svg('alert')}<div class="banner-body"><strong>Could not finish setup</strong><span class="banner-sub">${esc(wizard.error)}</span></div></div>`
        : ''
    }`;
}

function installStepsHtml(wizard, latest, download) {
  const percent = Math.round(download?.percent || 0);
  const startDone = Boolean(wizard.result) || (wizard.installing && isRunning());
  const states = [
    { label: 'Resolve', done: Boolean(latest), active: Boolean(wizard.installing) && !latest },
    {
      label: 'Download',
      done: percent >= 100,
      active: Boolean(download) && (download.phase === 'download' || !download.phase),
    },
    {
      label: 'Verify',
      done: percent >= 100 && download?.phase !== 'verify',
      active: download?.phase === 'verify',
    },
    {
      label: 'Start',
      done: startDone,
      active:
        wizard.installing &&
        !startDone &&
        percent >= 100 &&
        ['preparing', 'starting', 'running'].includes(serverState().status),
    },
  ];
  return states
    .map(
      (item) =>
        `<span class="install-step ${item.done ? 'is-done' : item.active ? 'is-active' : ''}"><span class="tick">${item.done ? '✓' : ''}</span>${item.label}</span>`,
    )
    .join('');
}

function bindWizardInputs() {
  const dataDir = $('#wiz-dataDir');
  if (dataDir) {
    dataDir.addEventListener('input', () => {
      state.wizard.draft.dataDir = dataDir.value;
    });
  }
  const publicUrl = $('#wiz-publicUrl');
  if (publicUrl) {
    publicUrl.addEventListener('input', () => {
      state.wizard.draft.publicUrl = publicUrl.value;
    });
  }
  const port = $('#wiz-port');
  if (port) {
    port.addEventListener('input', () => {
      state.wizard.draft.port = port.value === '' ? '' : Number(port.value);
      scheduleWizardPortCheck();
    });
    updateWizardPortNote(Number(port.value));
  }
  for (const radio of $$('input[name="wiz-host"]')) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      state.wizard.draft.host = radio.value;
      const note = $('#wiz-lan-note');
      if (note) {
        note.innerHTML =
          radio.value === '0.0.0.0'
            ? `<div class="wizard-note is-warn" style="margin-top:16px">${svg('shield')}<div>LAN mode has no password until you enable multi-user accounts. Turn it on if other people share your network.</div></div>`
            : '';
      }
    });
  }
  const map = {
    'wiz-multiUser': 'multiUser',
    'wiz-startOnLaunch': 'startServerOnLaunch',
    'wiz-openUi': 'openUiOnReady',
    'wiz-autoLaunch': 'autoLaunch',
    'wiz-closeToTray': 'closeToTray',
  };
  for (const [id, key] of Object.entries(map)) {
    const input = $(`#${id}`);
    if (input) {
      input.addEventListener('change', () => {
        state.wizard.draft[key] = input.checked;
      });
    }
  }
}

function captureWizardDraft() {
  if (!state.wizard) return;
  const draft = state.wizard.draft;
  const dataDir = $('#wiz-dataDir');
  if (dataDir) draft.dataDir = dataDir.value.trim();
  const port = $('#wiz-port');
  if (port) draft.port = port.value === '' ? '' : Number(port.value);
  const publicUrl = $('#wiz-publicUrl');
  if (publicUrl) draft.publicUrl = publicUrl.value.trim();
  const checkedHost = $('input[name="wiz-host"]:checked');
  if (checkedHost) draft.host = checkedHost.value;
  const map = {
    'wiz-multiUser': 'multiUser',
    'wiz-startOnLaunch': 'startServerOnLaunch',
    'wiz-openUi': 'openUiOnReady',
    'wiz-autoLaunch': 'autoLaunch',
    'wiz-closeToTray': 'closeToTray',
  };
  for (const [id, key] of Object.entries(map)) {
    const input = $(`#${id}`);
    if (input) draft[key] = input.checked;
  }
}

function scheduleWizardPortCheck() {
  if (state.wizardPortTimer) clearTimeout(state.wizardPortTimer);
  const note = $('#wiz-port-note');
  if (note) {
    note.className = 'field-note';
    note.textContent = 'Checking availability…';
  }
  state.wizardPortTimer = setTimeout(() => {
    updateWizardPortNote(Number(state.wizard?.draft.port));
  }, 420);
}

async function updateWizardPortNote(port) {
  const note = $('#wiz-port-note');
  if (!note) return;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    note.className = 'field-note bad';
    note.textContent = 'Enter a port between 1 and 65535.';
    return;
  }
  try {
    const result = await bridge.checkPort(port);
    if (!result.available) {
      note.className = 'field-note bad';
      note.textContent = result.error || 'That port is unavailable.';
    } else {
      note.className = 'field-note ok';
      note.textContent = `Port ${port} is free.`;
    }
  } catch {
    note.className = 'field-note';
    note.textContent = `Port ${port}`;
  }
}

async function wizardNext() {
  if (!state.wizard) return;
  captureWizardDraft();
  const draft = state.wizard.draft;

  if (state.wizard.step === 1 && !String(draft.dataDir || '').trim()) {
    toast('Choose a data folder first.', 'warn');
    $('#wiz-dataDir')?.focus();
    return;
  }
  if (state.wizard.step === 2) {
    const port = Number(draft.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      toast('Enter a port between 1 and 65535.', 'warn');
      $('#wiz-port')?.focus();
      return;
    }
    const check = await bridge.checkPort(port).catch(() => null);
    if (check && !check.available) {
      toast(check.error || 'That port is already in use.', 'warn');
      return;
    }
  }
  if (state.wizard.step >= WIZARD_STEPS.length - 1) return;
  state.wizard.step += 1;
  renderWizard();
}

function wizardBack() {
  if (!state.wizard || state.wizard.installing) return;
  captureWizardDraft();
  state.wizard.step = Math.max(0, state.wizard.step - 1);
  renderWizard();
}

async function runInstall() {
  if (!state.wizard || state.wizard.installing) return;
  captureWizardDraft();
  const draft = state.wizard.draft;
  if (!String(draft.dataDir || '').trim()) {
    toast('Choose a data folder first.', 'warn');
    state.wizard.step = 1;
    renderWizard();
    return;
  }

  state.wizard.installing = true;
  state.wizard.error = null;
  state.wizard.result = null;
  renderWizard();

  try {
    const result = await bridge.completeSetup({
      dataDir: draft.dataDir,
      host: draft.host,
      port: draft.port,
      multiUser: draft.multiUser,
      publicUrl: draft.publicUrl,
      startServerOnLaunch: draft.startServerOnLaunch,
      openUiOnReady: draft.openUiOnReady,
      autoLaunch: draft.autoLaunch,
      closeToTray: draft.closeToTray,
      startNow: true,
    });

    applySnapshot(result);

    // start() returns as soon as the process is spawned; wait for the health
    // probe so the success screen reflects a server that can actually answer.
    let settled = result;
    const deadline = Date.now() + 30_000;
    while (
      settled?.state &&
      !['running', 'error', 'crashed', 'idle'].includes(settled.state.status) &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      settled = await bridge.getSnapshot();
      applySnapshot(settled);
    }

    state.logs = await bridge.getLogs();
    state.wizard.installing = false;

    if (settled.state?.status === 'error' || settled.state?.status === 'crashed') {
      state.wizard.error = settled.state.error || settled.state.detail || 'The server did not start.';
    } else if (settled.state?.status !== 'running') {
      state.wizard.error = 'The server did not answer in time. Open the logs to see what it printed.';
    } else {
      state.wizard.result = settled;
    }
    renderWizard();
  } catch (error) {
    state.wizard.installing = false;
    state.wizard.error = errorMessage(error, 'Setup could not finish.');
    renderWizard();
  }
}

async function pickWizardDirectory() {
  if (isPreview) {
    toast('The folder picker is only available in the desktop app.', 'warn');
    return;
  }
  try {
    const dir = await bridge.pickDirectory();
    if (!dir || !state.wizard) return;
    state.wizard.draft.dataDir = dir;
    const input = $('#wiz-dataDir');
    if (input) input.value = dir;
  } catch (error) {
    toast(errorMessage(error, 'Could not open the folder picker.'), 'error');
  }
}

function closeWizardAfterSetup() {
  state.wizard = null;
  $('#wizard-root').innerHTML = '';
  document.body.classList.remove('wizard-open');
  state.view = 'dashboard';
  state.mountedView = null;
  state.dashboardKey = '';
  $$('.rail-btn').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.view === 'dashboard'));
  const main = $('#main');
  main.innerHTML = '';
  render(true);
  toast('Atlas is ready');
}

async function skipSetup() {
  if (!state.wizard) return;
  captureWizardDraft();
  const ok = await confirmDialog({
    title: 'Skip setup for now?',
    message: 'Atlas will open with sensible defaults. You can run the wizard again from Settings, and the server will download on first start.',
    confirmLabel: 'Skip setup',
  });
  if (!ok) return;
  try {
    const result = await bridge.completeSetup({
      ...state.wizard.draft,
      startNow: false,
    });
    state.snapshot = result;
    state.wizard = null;
    $('#wizard-root').innerHTML = '';
    document.body.classList.remove('wizard-open');
    state.mountedView = null;
    $('#main').innerHTML = '';
    render(true);
    toast('Setup skipped — you can start Atlas whenever you are ready');
  } catch (error) {
    toast(errorMessage(error, 'Could not save your setup.'), 'error');
  }
}

function paintWizardProgress() {
  if (!state.wizard) return;
  const download = serverState().download;
  const bar = $('#wiz-bar');
  if (!bar || !download) return;
  const percent = Math.round(download.percent || 0);
  bar.style.width = `${percent}%`;
  const percentEl = $('#wiz-percent');
  if (percentEl) percentEl.textContent = `${percent}%`;
  const title = $('#wiz-phase-title');
  if (title) title.textContent = download.message || 'Installing…';
  const sub = $('#wiz-phase-sub');
  if (sub) {
    sub.textContent = download.total
      ? `${formatBytes(download.received)} of ${formatBytes(download.total)}${download.speed ? ` · ${formatBytes(download.speed)}/s` : ''}`
      : 'Preparing the release';
  }
  const steps = $('#wiz-steps');
  if (steps) steps.innerHTML = installStepsHtml(state.wizard, snap().latest, download);
}

/* ------------------------------------------------------------------------ */
/* Launcher feature suite: streams, clients, QR, appearance, security        */
/* ------------------------------------------------------------------------ */

state.streams = null;
state.streamsTab = 'live';
state.streamsLoading = false;
state.streamsError = '';
state.channelQuery = '';
state.radioQuery = '';
state.radioResults = null;
state.clients = null;
state.clientsLoading = false;
state.radioBusy = false;

const TR_TEXT = {
  Extensions: 'Uzantılar',
  EXTENSIONS: 'UZANTILAR',
  'Install and supervise optional external apps from the Atlas extension catalog.':
    'Atlas uzantı kataloğundan isteğe bağlı harici uygulamaları kurun ve yönetin.',
  Repository: 'Depo',
  'Refresh catalog': 'Kataloğu yenile',
  'Reading the extension catalog…': 'Uzantı kataloğu okunuyor…',
  Running: 'Çalışıyor',
  'Starting…': 'Başlatılıyor…',
  Installed: 'Kurulu',
  'Not installed': 'Kurulu değil',
  'Not available for': 'Şunun için kullanılamaz:',
  Supported: 'Destekleniyor',
  'Unverified software': 'Doğrulanmamış yazılım',
  'This extension has not completed independent review or clean-machine acceptance. Its publisher warns that support is not claimed. Only install it if you understand and accept that risk.':
    'Bu uzantı bağımsız incelemeyi veya temiz makine kabulünü tamamlamadı. Yayıncısı destek iddia etmediğini belirtiyor. Riski anlıyor ve kabul ediyorsanız kurun.',
  'Extensions are unavailable': 'Uzantılar kullanılamıyor',
  'Try again': 'Tekrar dene',
  'Python 3.11+ not found': 'Python 3.11+ bulunamadı',
  Catalog: 'Katalog',
  'Catalog not downloaded': 'Katalog indirilmedi',
  'catalog extensions': 'katalog uzantısı',
  installed: 'kurulu',
  running: 'çalışıyor',
  'Python helper': 'Python yardımcısı',
  updated: 'güncellendi',
  'Set up extension support': 'Uzantı desteğini hazırla',
  'The launcher downloads the reviewed Atlas extension catalog and runs its small Python validation helper. Nothing is installed or started until you choose an extension.':
    'Başlatıcı, incelenen Atlas uzantı kataloğunu ve küçük doğrulama yardımcısını indirir. Bir uzantı seçene kadar hiçbir şey kurulmaz veya başlatılmaz.',
  'Required: 64-bit Python 3.11 or newer on PATH.': 'Gerekli: PATH üzerinde 64 bit Python 3.11 veya üzeri.',
  'Currently only extensions that declare native Windows x64 support can be installed.':
    'Şu anda yalnızca yerel Windows x64 desteği bildiren uzantılar kurulabilir.',
  'The exact catalog, manifest hashes and every artifact are verified before installation.':
    'Kurulumdan önce katalog, manifest özetleri ve her yapıt doğrulanır.',
  'Download extension catalog': 'Uzantı kataloğunu indir',
  'Get Python': 'Python edin',
  'Python is required': 'Python gerekli',
  Recheck: 'Yeniden denetle',
  'The catalog is visible here, but the current extension packages target native Windows x64. Running and installing are disabled on this platform.':
    'Katalog burada görünür, ancak mevcut uzantı paketleri yerel Windows x64 içindir. Bu platformda kurulum ve çalıştırma devre dışıdır.',
  'Catalog warning': 'Katalog uyarısı',
  'Update to': 'Şuna güncelle:',
  Install: 'Kur',
  'Working…': 'Çalışıyor…',
  'external project': 'harici proje',
  Trust: 'Güven',
  Healthy: 'Sağlıklı',
  Unhealthy: 'Sağlıksız',
  'Manifest check failed': 'Manifest denetimi başarısız',
  Uninstall: 'Kaldır',
  Diagnostics: 'Tanılama',
  logs: 'kayıtları',
  'No extensions found': 'Uzantı bulunamadı',
  'The catalog is empty or could not be read.': 'Katalog boş veya okunamadı.',
  'Acknowledgement phrase': 'Onay ifadesi',
  'This package remains unverified. Type the exact acknowledgement phrase from its manifest to continue.':
    'Bu paket doğrulanmamış durumda. Devam etmek için manifestindeki onay ifadesini aynen yazın.',
  Continue: 'Devam',
  'Download the extension catalog first.': 'Önce uzantı kataloğunu indirin.',
  Overview: 'Genel Bakış',
  Endpoints: 'Adresler',
  Streams: 'Akışlar',
  Clients: 'İstemciler',
  Logs: 'Kayıtlar',
  Settings: 'Ayarlar',
  'Server status, endpoints and recent activity. Every URL the server prints is collected below.':
    'Sunucu durumu, adresler ve son etkinlik. Sunucunun yazdığı her adres aşağıda toplanır.',
  'Everything Atlas serves': 'Atlas’ın sunduğu her şey',
  'Configuration': 'Yapılandırma',
  'Connected players': 'Bağlı oynatıcılar',
  'Catalog and sources': 'Katalog ve kaynaklar',
  'Server output': 'Sunucu çıktısı',
  'Atlas Server': 'Atlas Sunucusu',
  'Server build': 'Sunucu derlemesi',
  Runtime: 'Çalışma',
  Launcher: 'Başlatıcı',
  Maintenance: 'Bakım',
  Appearance: 'Görünüm',
  'Access & security': 'Erişim ve güvenlik',
  'Network & services': 'Ağ ve servisler',
  'Backup, automation & stats': 'Yedek, otomasyon ve istatistik',
  Theme: 'Tema',
  Language: 'Dil',
  Accent: 'Vurgu rengi',
  Dark: 'Koyu',
  Light: 'Açık',
  English: 'İngilizce',
  'Türkçe': 'Türkçe',
  Coral: 'Mercan',
  Ocean: 'Okyanus',
  Forest: 'Orman',
  Violet: 'Menekşe',
  'Start server': 'Sunucuyu başlat',
  Start: 'Başlat',
  Stop: 'Durdur',
  Restart: 'Yeniden başlat',
  Refresh: 'Yenile',
  'Check for updates': 'Güncellemeleri denetle',
  'Save changes': 'Değişiklikleri kaydet',
  Discard: 'Vazgeç',
  Cancel: 'İptal',
  Save: 'Kaydet',
  Close: 'Kapat',
  Copy: 'Kopyala',
  Open: 'Aç',
  Delete: 'Sil',
  Generate: 'Oluştur',
  Browse: 'Gözat',
  'Copy all': 'Tümünü kopyala',
  'Copy visible': 'Görüneni kopyala',
  'Clear list': 'Listeyi temizle',
  'Clear': 'Temizle',
  'Refresh playlists': 'Listeleri yenile',
  'Check stream health': 'Yayın sağlığını denetle',
  'Save schedule': 'Zamanlamayı kaydet',
  'Reset overrides': 'Geçersiz kılmaları sıfırla',
  'Hide geo': 'Coğrafi engellileri gizle',
  'Hide dead': 'Ölüleri gizle',
  'Unhide all': 'Tümünü göster',
  'Import files': 'Dosya içe aktar',
  'Open media playlist': 'Medya listesini aç',
  'Open radio playlist': 'Radyo listesini aç',
  'Open Web UI': 'Web arayüzünü aç',
  'Add EPG': 'EPG ekle',
  'Add URL': 'Adres ekle',
  'Add station': 'İstasyon ekle',
  'Import .m3u': '.m3u içe aktar',
  'Apply country': 'Ülkeyi uygula',
  'Refresh catalog': 'Kataloğu yenile',
  'Refresh EPG': 'EPG’yi yenile',
  'Refresh clients': 'İstemcileri yenile',
  'Connected now': 'Şu anda bağlı',
  'Recent connections': 'Son bağlantılar',
  'Local media & music': 'Yerel medya ve müzik',
  'Internet radio': 'İnternet radyosu',
  'Radio directory': 'Radyo dizini',
  'Quick actions': 'Hızlı işlemler',
  'Public free-to-air playlists': 'Herkese açık ücretsiz listeler',
  'Custom M3U playlists': 'Özel M3U listeleri',
  'Catalog and schedule': 'Katalog ve zamanlama',
  'TV guide (EPG)': 'TV rehberi (EPG)',
  Channels: 'Kanallar',
  'Add unmatched new channels': 'Eşleşmeyen yeni kanalları ekle',
  'Auto-refresh': 'Otomatik yenileme',
  'After refresh': 'Yenilemeden sonra',
  'Health check': 'Sağlık denetimi',
  'Require a username and password': 'Kullanıcı adı ve parola iste',
  'Limit failed sign-ins': 'Başarısız girişleri sınırla',
  'LAN allowlist': 'Yerel ağ izin listesi',
  'Admin token': 'Yönetici jetonu',
  'Token': 'Jeton',
  'HTTPS (TLS)': 'HTTPS (TLS)',
  'Advertise with mDNS / Zeroconf': 'mDNS / Zeroconf ile duyur',
  'Service name': 'Servis adı',
  'Keep this computer awake': 'Bu bilgisayarı uyanık tut',
  'Export backup': 'Yedek dışa aktar',
  'Restore backup': 'Yedekten geri yükle',
  'Reset counters': 'Sayaçları sıfırla',
  'Total starts': 'Toplam başlatma',
  'Automatic recoveries': 'Otomatik kurtarma',
  'Last start': 'Son başlatma',
  'Last crash': 'Son çökme',
  'No certificate yet': 'Henüz sertifika yok',
  'Regenerate': 'Yeniden oluştur',
  'Export certificate': 'Sertifikayı dışa aktar',
  'Import certificate': 'Sertifika içe aktar',
  'Fingerprint': 'Parmak izi',
  'Valid until': 'Geçerlilik sonu',
  'Addresses': 'Adresler',
  'Proxy': 'Vekil sunucu',
  'About': 'Hakkında',
  'Links': 'Bağlantılar',
  'Paths': 'Yollar',
  'Data': 'Veri',
  'Binaries': 'İkili dosyalar',
  'Log': 'Kayıt',
  'Server': 'Sunucu',
  'Platform': 'Platform',
  'Launcher version': 'Başlatıcı sürümü',
  'All': 'Tümü',
  'Errors': 'Hatalar',
  'Live + EPG': 'Canlı + EPG',
  'Auth': 'Kimlik doğrulama',
  'Schedule': 'Zamanlama',
  'Info': 'Bilgi',
  'Warnings': 'Uyarılar',
  'Search channels…': 'Kanal ara…',
  'Search stations worldwide…': 'Dünyada istasyon ara…',
  'Station name': 'İstasyon adı',
  'Custom name': 'Özel ad',
  'Custom group': 'Özel grup',
  'Automatic': 'Otomatik',
  'Pin': 'Sabitle',
  'Pinned': 'Sabitlendi',
  'Add': 'Ekle',
  'Hide': 'Gizle',
  'Enable': 'Etkinleştir',
  'active now': 'şu anda etkin',
  'in the last 30 minutes': 'son 30 dakikada',
  'last refresh': 'son yenileme',
  'base channels': 'temel kanal',
  'backup mirrors': 'yedek yayın',
  'extra channels': 'ek kanal',
  'healthy streams': 'sağlıklı yayın',
  'geo-blocked': 'coğrafi engelli',
  'offline': 'çevrimdışı',
  'audio files': 'ses dosyası',
  'audio file': 'ses dosyası',
  'video files': 'video dosyası',
  'video file': 'video dosyası',
  'local media': 'yerel medya',
  'radio enabled': 'etkin radyo',
  'catalog stations': 'katalog istasyonu',
  'Country': 'Ülke',
  'Cached stations': 'Önbellekteki istasyonlar',
  'Last refresh': 'Son yenileme',
  'No endpoints yet': 'Henüz adres yok',
  'No custom playlists added yet.': 'Henüz özel liste eklenmedi.',
  'No custom XMLTV URLs.': 'Özel XMLTV adresi yok.',
  'No channels match that search.': 'Aramayla eşleşen kanal yok.',
  'No local media yet. Import MP3, FLAC, OGG, Opus, MP4 or MKV files.':
    'Henüz yerel medya yok. MP3, FLAC, OGG, Opus, MP4 veya MKV dosyaları içe aktarın.',
  'No saved stations.': 'Kayıtlı istasyon yok.',
  'No player has connected yet': 'Henüz bir oynatıcı bağlanmadı',
  'Active now': 'Şu anda etkin',
  'Read-only public token plus an admin token for /backup and settings endpoints.':
    '/backup ve ayar uçları için salt okunur genel jeton ve yönetici jetonu.',
  'Manage live playlists, EPG sources, local media and internet radio. Changes apply without restarting the server.':
    'Canlı listeleri, EPG kaynaklarını, yerel medyayı ve internet radyosunu yönetin. Değişiklikler sunucu yeniden başlatılmadan uygulanır.',
  'Players that connected to the server and which channel they opened.':
    'Sunucuya bağlanan oynatıcılar ve açtıkları kanal.',
  'Stdout and stderr from the running server, streamed live. URLs are harvested from these lines.':
    'Çalışan sunucunun standart çıktısı ve hata çıktısı, canlı akış. Adresler bu satırlardan toplanır.',
  'Runtime options are passed to the server as flags. Launcher options control how Atlas behaves on this computer.':
    'Çalışma seçenekleri sunucuya bayrak olarak aktarılır. Başlatıcı seçenekleri Atlas’ın bu bilgisayardaki davranışını belirler.',
  'Curated open lists. Toggle to merge backups into the live catalog.':
    'Derlenmiş açık listeler. Yedekleri canlı kataloğa katmak için açın.',
  'Remote URLs or a local .m3u file up to 6 MB.':
    'Uzak adresler veya 6 MB’a kadar yerel bir .m3u dosyası.',
  'Refresh cadence for playlists and guides.': 'Listeler ve rehberler için yenileme sıklığı.',
  'Off attaches extra playlists as backup sources only.':
    'Kapalıyken ek listeler yalnızca yedek kaynak olarak eklenir.',
  'Scan streams after each refresh': 'Her yenilemeden sonra yayınları denetle',
  'Toggle to merge backups into the live catalog.': 'Yedekleri canlı kataloğa katmak için açın.',
  'Kept for 30 minutes after a player disconnects.':
    'Bir oynatıcı ayrıldıktan sonra 30 dakika saklanır.',
  'Station catalogue metadata.': 'İstasyon kataloğu üst verisi.',
  'Open the generated playlists in a player or browser.':
    'Oluşturulan listeleri bir oynatıcıda veya tarayıcıda açın.',
  'Served with HTTP range seeking at /media.m3u.':
    '/media.m3u üzerinden HTTP aralık desteğiyle sunulur.',
  'Radio Browser catalog, cached for six hours.': 'Radio Browser kataloğu, altı saat önbelleklenir.',
  'Players that connected to the server and which channel they opened.':
    'Sunucuya bağlanan oynatıcılar ve açtıkları kanal.',
  'The launcher fronts the server with a small reverse proxy, so HTTPS, password sign-in and IP filtering work on desktop too.':
    'Başlatıcı, sunucunun önüne küçük bir vekil sunucu koyar; böylece HTTPS, parolalı giriş ve IP filtreleme masaüstünde de çalışır.',
  'Basic Auth for every request that does not originate on this computer.':
    'Bu bilgisayardan gelmeyen her istek için temel kimlik doğrulama.',
  'Ten wrong passwords within five minutes block the address temporarily.':
    'Beş dakika içinde on hatalı parola, adresi geçici olarak engeller.',
  'Comma-separated IPs or CIDR ranges. Requests from this computer always bypass the filter.':
    'Virgülle ayrılmış IP veya CIDR aralıkları. Bu bilgisayardan gelen istekler filtreyi her zaman atlar.',
  '/backup and settings endpoints.': '/backup ve ayar uçları.',
  'Send it as': 'Şu biçimde gönderin:',
  'Serve the same port over HTTPS with a self-signed certificate. Players must trust the fingerprint once.':
    'Aynı bağlantı noktasını kendinden imzalı sertifikayla HTTPS üzerinden sun.',
  'Publishes the web UI and WebDAV as local services so TVs and players find Atlas automatically.':
    'Web arayüzünü ve WebDAV’ı yerel servis olarak duyurur; TV’ler ve oynatıcılar Atlas’ı otomatik bulur.',
  'Prevents sleep and display blanking while the server is running. Battery guard still releases the lock below 15%.':
    'Sunucu çalışırken uykuyu ve ekran kararmasını engeller. Pil koruması %15 altında kilidi bırakır.',
  'Move the server to another computer, or check how often the launcher had to recover it.':
    'Sunucuyu başka bir bilgisayara taşıyın veya başlatıcının sunucuyu kaç kez kurtardığını görün.',
  'Light or dark surface with an accent palette. The choice is mirrored to the server\'s web UI.':
    'Vurgu paletiyle açık veya koyu yüzey. Seçim sunucunun web arayüzüne de yansıtılır.',
  'Palettes come from the Atlas server interface: sandstone, teal, sage and dusk.':
    'Renk paletleri Atlas sunucu arayüzünden gelir: kum taşı, turkuaz, adaçayı ve alacakaranlık.',
  'Where the server stores data and how it listens on the network.':
    'Sunucunun verileri nerede tuttuğu ve ağda nasıl dinlediği.',
  'How the launcher behaves when it opens and when the window closes.':
    'Başlatıcının açılırken ve pencere kapanırken nasıl davrandığı.',
  'Setup, logs and the data folder.': 'Kurulum, kayıtlar ve veri klasörü.',
  'Every 6h': 'Her 6 saatte',
  'Every 12h': 'Her 12 saatte',
  'Every 24h': 'Her 24 saatte',
  'Off': 'Kapalı',
  'On': 'Açık',
  'auto': 'otomatik',
  'manual': 'elle',
  'always on': 'her zaman açık',
  'TR · always on': 'TR · her zaman açık',
  'favorites': 'favori',
  'hidden': 'gizli',
  'renamed': 'adlandırılmış',
  'pinned': 'sabitlenmiş',
  'channel overrides': 'kanal geçersiz kılması',
  'requests': 'istek',
  'active now': 'şu anda etkin',
  'last': 'son',
  'Live TV': 'Canlı TV',
  'Live TV & EPG': 'Canlı TV ve EPG',
  'Media & Radio': 'Medya ve Radyo',
  'Media &amp; Radio': 'Medya ve Radyo',
  'Preview mode': 'Önizleme modu',
  'LAUNCHER': 'BAŞLATICI',
  'Server online': 'Sunucu çevrimiçi',
  Online: 'Çevrimiçi',
  'Server status': 'Sunucu durumu',
  Endpoints: 'Adresler',
  Library: 'Kitaplık',
  'Live TV': 'Canlı TV',
  Providers: 'Sağlayıcılar',
  'View all': 'Tümünü gör',
  'Open logs': 'Kayıtları aç',
  'Live activity': 'Canlı etkinlik',
  'Open web UI': 'Web arayüzünü aç',
  'Atlas Server is running': 'Atlas Sunucusu çalışıyor',
  'Atlas Server is stopped': 'Atlas Sunucusu durdu',
  'Server stopped unexpectedly': 'Sunucu beklenmedik şekilde durdu',
  'Server failed to start': 'Sunucu başlatılamadı',
  'Starting Atlas Server': 'Atlas Sunucusu başlatılıyor',
  'Stopping Atlas Server': 'Atlas Sunucusu durduruluyor',
  'Check for updates': 'Güncellemeleri denetle',
  'Harvested from the startup log and': 'Başlangıç kaydından ve',
  'This PC': 'Bu bilgisayar',
  'Local network': 'Yerel ağ',
  'Web UI · this PC': 'Web Arayüzü · bu bilgisayar',
  'Web UI · local network': 'Web Arayüzü · yerel ağ',
  'is available': 'kullanılabilir',
  'lines buffered': 'satır tamponda',
  'Release notes': 'Sürüm notları',
  'Install': 'Kur',
  'Port': 'Bağlantı noktası',
  'local files': 'yerel dosya',
  'backup mirrors': 'yedek yayın',
  'extra playlists': 'ek liste',
  'radio stations': 'radyo istasyonu',
  'interfaces': 'arayüz',
  'No output yet. Start the server to watch it come up.':
    'Henüz çıktı yok. Sunucuyu başlatıp açılışını izleyin.',
  "Endpoints appear here as soon as the server prints its startup banner.":
    'Sunucu başlangıç bildirimini yazdığı anda adresler burada görünür.',

  'Server stopped': 'Sunucu durdu',
  'Refresh': 'Yenile',
  'Loading connected players…': 'Bağlı oynatıcılar yükleniyor…',
  'Loading the server catalog…': 'Sunucu kataloğu yükleniyor…',
  'Refreshing clients…': 'İstemciler yenileniyor…',
  'Could not read clients': 'İstemciler okunamadı',
  'Live catalog unavailable': 'Canlı katalog kullanılamıyor',
  'Start Atlas Server to manage live streams.': 'Canlı yayınları yönetmek için Atlas Sunucusunu başlatın.',
  'View endpoints': 'Adresleri gör',
  'Open endpoints': 'Adresleri aç',
  'Search': 'Ara',
  'Label (optional)': 'Etiket (isteğe bağlı)',
  'Station name': 'İstasyon adı',
  'No stations matched that search.': 'Aramayla eşleşen istasyon yok.',
  'Extra read-only folder': 'Ek salt okunur klasör',
  'Saving…': 'Kaydediliyor…',

};
const textOriginals = new WeakMap();
let activeLanguage = 'en';

function currentLanguage() {
  const current = state.draftDirty && state.draft ? { ...settings(), ...state.draft } : settings();
  return current.language === 'tr' ? 'tr' : 'en';
}

function t(text) {
  return currentLanguage() === 'tr' ? TR_TEXT[text] || text : text;
}

function translateTextNode(node, language) {
  if (!node.nodeValue || !node.nodeValue.trim()) return;
  const parent = node.parentElement;
  if (!parent || ['SCRIPT', 'STYLE', 'CODE', 'PRE'].includes(parent.tagName)) return;
  let original = textOriginals.get(node);
  if (original === undefined) {
    original = node.nodeValue;
    textOriginals.set(node, original);
  }
  const key = original.trim();
  if (language !== 'tr' || !TR_TEXT[key]) {
    if (node.nodeValue !== original) node.nodeValue = original;
    return;
  }
  const leading = original.slice(0, original.indexOf(key));
  const trailing = original.slice(original.indexOf(key) + key.length);
  node.nodeValue = `${leading}${TR_TEXT[key]}${trailing}`;
}

function applyLanguage() {
  const language = currentLanguage();
  if (language === activeLanguage && language === 'en') return;
  document.documentElement.lang = language;
  const walker = document.createTreeWalker(document.body, 4);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) translateTextNode(node, language);
  activeLanguage = language;
}

const Observer = globalThis.MutationObserver || window.MutationObserver;
if (Observer) {
  const languageObserver = new Observer(() => {
    if (activeLanguage === 'tr') applyLanguage();
  });
  languageObserver.observe(document.body, { childList: true, subtree: true });
}

const ACCENTS = {
  coral: { primary: '#f59879', container: '#4a251b', onPrimary: '#17120f' },
  ocean: { primary: '#73b7ff', container: '#17324a', onPrimary: '#0b1521' },
  forest: { primary: '#72d6a0', container: '#173a2a', onPrimary: '#0b1712' },
  violet: { primary: '#c2a0ff', container: '#2c2145', onPrimary: '#151021' },
};

function applyAppearance() {
  const current = state.draftDirty && state.draft ? { ...settings(), ...state.draft } : settings();
  const root = document.documentElement;
  root.dataset.theme = current.themeMode === 'light' ? 'light' : 'dark';
  root.dataset.accent = ACCENTS[current.accent] ? current.accent : 'coral';
  root.lang = current.language === 'tr' ? 'tr' : 'en';
  applyLanguage();
}

function apiClient() {
  return {
    request: (path, method = 'GET', body = null) => {
      if (isPreview) return bridge.apiRequest(path, method, body);
      return bridge.apiRequest(path, method, body);
    },
  };
}

async function apiCall(path, method = 'GET', body = null) {
  return apiClient().request(path, method, body);
}

function openModal(html, { wide = false } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-overlay" data-modal-backdrop>
    <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true">${html}</div>
  </div>`;
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.querySelector('[data-modal-backdrop]').addEventListener('click', (event) => {
    if (event.target === event.currentTarget) close();
  });
  for (const button of $$('[data-modal-close]', root)) button.addEventListener('click', close);
  return close;
}

async function showQrDialog(url, label = 'Atlas endpoint') {
  let image = '';
  try {
    image = await bridge.generateQr(url);
  } catch (error) {
    openModal(`
      <div class="modal-head"><div><p class="eyebrow">Scan to connect</p><h3>${esc(label)}</h3></div><button class="icon-btn" data-modal-close>${svg('x')}</button></div>
      <div class="qr-empty">${svg('qr')}<p>${esc(errorMessage(error, 'QR rendering is unavailable here.'))}</p></div>
      <code class="qr-url">${esc(url)}</code>
      <div class="modal-actions"><button class="btn" data-copy="${esc(url)}">${svg('copy')}Copy URL</button><button class="btn btn-primary" data-open="${esc(url)}">${svg('external')}Open</button></div>
    `);
    return;
  }
  openModal(`
    <div class="modal-head"><div><p class="eyebrow">Scan to connect</p><h3>${esc(label)}</h3></div><button class="icon-btn" data-modal-close>${svg('x')}</button></div>
    <div class="qr-wrap"><img class="qr-image" src="${image}" alt="QR code for ${esc(url)}" /></div>
    <code class="qr-url">${esc(url)}</code>
    <div class="modal-actions"><button class="btn" data-copy="${esc(url)}">${svg('copy')}Copy URL</button><button class="btn btn-primary" data-open="${esc(url)}">${svg('external')}Open</button></div>
  `);
}

function networkKindFor(entry) {
  const url = String(entry.url || '');
  let host = '';
  try { host = new URL(url).hostname; } catch { host = ''; }
  if (host === '127.0.0.1' || host === 'localhost' || host === '::1') return 'localhost';
  const found = (snap().network || []).find((item) => item.address === host);
  return found?.kind || (entry.scope === 'local' ? 'localhost' : 'other');
}

const NETWORK_LABELS = {
  wifi: 'Wi-Fi / LAN',
  ethernet: 'Ethernet',
  tailscale: 'Tailscale',
  vpn: 'VPN / Tunnel',
  localhost: 'Localhost',
  other: 'Other network',
};

function urlHost(entry) {
  try { return new URL(entry.url).hostname; } catch { return ''; }
}

function networkFilterOptions() {
  const seen = new Map();
  for (const entry of state.urls || []) {
    const host = urlHost(entry);
    if (host && !seen.has(host)) seen.set(host, networkKindFor(entry));
  }
  return [...seen.entries()]
    .sort((a, b) => (a[1] === 'localhost' ? 1 : b[1] === 'localhost' ? -1 : a[0].localeCompare(b[0])))
    .map(([address, kind]) => `<option value="${esc(address)}" ${state.urlHost === address ? 'selected' : ''}>${NETWORK_LABELS[kind] || kind} · ${esc(address)}</option>`)
    .join('');
}

/* --- Clients ------------------------------------------------------------ */

function mountClients(force = false) {
  if (force || state.mountedView !== 'clients') {
    state.mountedView = 'clients';
    $('#main').innerHTML = `
      <section class="view" id="clients-view">
        <div class="view-head">
          <div><p class="eyebrow">Connected players</p><h1>Clients</h1>
          <p class="sub">Players that connected to the server and which channel they opened.</p></div>
          <div class="head-actions"><button class="btn" data-action="clients-refresh">${svg('refresh')}Refresh</button>
          <button class="btn btn-danger" data-action="clients-clear">${svg('trash')}Clear list</button></div>
        </div>
        <div id="clients-content"><div class="manage-loading"><span class="spinner"></span>Loading connected players…</div></div>
      </section>`;
  }
  if (!state.clients && !state.clientsLoading) loadClients();
  else paintClients();
}

async function loadClients() {
  state.clientsLoading = true;
  try {
    const response = await apiCall('/clients');
    state.clients = response?.clients || response || { clients: [] };
  } catch (error) {
    state.clients = { clients: [], error: errorMessage(error, 'Could not read clients.') };
  } finally {
    state.clientsLoading = false;
    if (state.view === 'clients') paintClients();
  }
}

function paintClients() {
  const root = $('#clients-content');
  if (!root) return;
  if (state.clientsLoading) {
    root.innerHTML = '<div class="manage-loading"><span class="spinner"></span>Refreshing clients…</div>';
    return;
  }
  const data = state.clients || {};
  const clients = data.clients || [];
  if (data.error) {
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">${svg('alert')}</div><h3>Could not read clients</h3><p>${esc(data.error)}</p></div>`;
    return;
  }
  if (!clients.length) {
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">${svg('users')}</div><h3>No player has connected yet</h3>
      <p>Open a player with one of the playlist addresses and it will show up here with its channel and request counts.</p>
      <button class="btn btn-primary" data-action="view-urls">View endpoints</button></div>`;
    return;
  }
  const active = clients.filter((client) => client.active);
  const recent = clients.filter((client) => !client.active);
  const row = (client) => `
    <article class="client-row">
      <span class="client-dot ${client.active ? 'is-online' : ''}"></span>
      <div class="client-body">
        <div class="client-title">${esc(client.client || 'Unknown player')} <span class="client-ip">${esc(client.ip || '')}</span></div>
        <div class="client-meta">${client.channel_name ? `${t('Channel')}: ${esc(client.channel_name)}` : t('No channel opened')}${client.platform ? ` · ${esc(client.platform)}` : ''}</div>
      </div>
      <div class="client-stats">
        <span>${Number(client.request_count || 0)} ${t('requests')}</span>
        <span>${formatBytes(client.bytes_streamed || 0)}</span>
        <span>${client.active ? t('active now') : `${t('last')} ${timeAgo(new Date((client.last_seen || 0) * 1000).toISOString())}`}</span>
      </div>
    </article>`;
  root.innerHTML = `
    <div class="manage-stats">
      <div class="manage-stat"><strong>${active.length}</strong><span>active now</span></div>
      <div class="manage-stat"><strong>${clients.length}</strong><span>in the last 30 minutes</span></div>
      <div class="manage-stat"><strong>${data.updated_at ? timeAgo(new Date(data.updated_at * 1000).toISOString()) : 'just now'}</strong><span>last refresh</span></div>
    </div>
    ${active.length ? `<section class="panel manage-panel"><div class="panel-head"><div><h2 class="panel-title">Connected now</h2></div></div><div class="client-list">${active.map(row).join('')}</div></section>` : ''}
    <section class="panel manage-panel"><div class="panel-head"><div><h2 class="panel-title">Recent connections</h2><p class="panel-sub">Kept for 30 minutes after a player disconnects.</p></div></div>
    <div class="client-list">${recent.length ? recent.map(row).join('') : '<p class="manage-muted">No recent connections.</p>'}</div></section>`;
}

/* --- Extensions -------------------------------------------------------- */

function mountExtensions(force = false) {
  if (force || state.mountedView !== 'extensions') {
    state.mountedView = 'extensions';
    $('#main').innerHTML = `
      <section class="view" id="extensions-view">
        <div class="view-head">
          <div><p class="eyebrow">${t('EXTENSIONS')}</p><h1>${t('Extensions')}</h1>
          <p class="sub">${t('Install and supervise optional external apps from the Atlas extension catalog.')}</p></div>
          <div class="head-actions">
            <button class="btn" data-action="extensions-open-repo">${svg('external')}${t('Repository')}</button>
            <button class="btn btn-primary" data-action="extensions-refresh">${svg('refresh')}${t('Refresh catalog')}</button>
          </div>
        </div>
        <div id="extensions-content"><div class="manage-loading"><span class="spinner"></span>${t('Reading the extension catalog…')}</div></div>
      </section>`;
  }
  if (!state.extensions && !state.extensionsLoading) loadExtensions();
  else paintExtensions();
}

async function loadExtensions({ setup = false, force = false } = {}) {
  if (!bridge.extensions) {
    state.extensionsError = 'This build does not expose the extension manager.';
    paintExtensions();
    return;
  }
  state.extensionsLoading = true;
  state.extensionsError = '';
  paintExtensions();
  try {
    const response = setup
      ? await bridge.extensions.setup({ force })
      : await bridge.extensions.status();
    if (!response?.ok) {
      state.extensionsError = response?.error?.message || 'The extension catalog could not be read.';
    } else {
      state.extensions = response.data;
    }
  } catch (error) {
    state.extensionsError = errorMessage(error, 'The extension catalog could not be read.');
  } finally {
    state.extensionsLoading = false;
    if (state.view === 'extensions') paintExtensions();
  }
}

function extensionBadge(ext) {
  if (ext.running?.status === 'running') return `<span class="extension-badge is-running">${t('Running')}</span>`;
  if (ext.running?.status === 'starting') return `<span class="extension-badge is-running">${t('Starting…')}</span>`;
  if (ext.installed) return `<span class="extension-badge is-installed">${t('Installed')}</span>`;
  return `<span class="extension-badge">${t('Not installed')}</span>`;
}

function extensionSupportText(ext, data) {
  const platform = data?.platform || {};
  if (!ext.target) return `${t('Not available for')} ${platform.os || 'this platform'} ${platform.arch || ''}`.trim();
  const support = ext.target.support || 'unknown';
  const verification = ext.target.verification || 'unknown';
  if (ext.targetVerified) return `${t('Supported')} · ${verification}`;
  return `${support} · ${verification}`;
}

function extensionPolicyWarning(ext) {
  if (ext.targetVerified) return '';
  return `<div class="extension-warning">${svg('alert')}
    <div><strong>${t('Unverified software')}</strong>
    <p>${t('This extension has not completed independent review or clean-machine acceptance. Its publisher warns that support is not claimed. Only install it if you understand and accept that risk.')}</p>
    ${ext.policy?.notes ? `<p class="extension-note">${esc(ext.policy.notes)}</p>` : ''}</div></div>`;
}

function paintExtensions() {
  const root = $('#extensions-content');
  if (!root) return;
  if (state.extensionsLoading && !state.extensions) {
    root.innerHTML = `<div class="manage-loading"><span class="spinner"></span>${t('Reading the extension catalog…')}</div>`;
    return;
  }
  if (state.extensionsError && !state.extensions) {
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">${svg('alert')}</div><h3>${t('Extensions are unavailable')}</h3><p>${esc(state.extensionsError)}</p>
      <button class="btn btn-primary" data-action="extensions-setup">${svg('download')}${t('Try again')}</button></div>`;
    return;
  }
  const data = state.extensions || {};
  const source = data.source || {};
  const python = data.python || {};
  const platform = data.platform || {};
  const extensions = data.extensions || [];
  const installed = extensions.filter((ext) => ext.installed).length;
  const running = extensions.filter((ext) => ext.running?.status === 'running').length;
  const pythonLabel = python.found ? `Python ${python.version}` : t('Python 3.11+ not found');
  const sourceLabel = source.ready
    ? `${t('Catalog')} ${data.catalog?.catalogVersion ? `v${data.catalog.catalogVersion}` : ''}${source.commit ? ` · ${source.commit.slice(0, 8)}` : ''}`
    : t('Catalog not downloaded');
  let html = `
    <div class="manage-stats extension-stats">
      <div class="manage-stat"><strong>${extensions.length}</strong><span>${t('catalog extensions')}</span></div>
      <div class="manage-stat"><strong>${installed}</strong><span>${t('installed')}</span></div>
      <div class="manage-stat"><strong>${running}</strong><span>${t('running')}</span></div>
      <div class="manage-stat"><strong class="${python.found ? '' : 'is-warn'}">${python.found ? esc(python.version) : '—'}</strong><span>${t('Python helper')}</span></div>
    </div>
    <div class="extension-sourcebar"><span class="extension-source-dot ${source.ready ? 'is-on' : ''}"></span>
      <span>${esc(sourceLabel)}</span><span class="extension-sep">·</span><span>${esc(pythonLabel)}</span>
      ${source.downloadedAt ? `<span class="extension-sep">·</span><span>${t('updated')} ${esc(timeAgo(source.downloadedAt))}</span>` : ''}
      <span class="extension-platform">${esc(platform.os || '')} ${esc(platform.arch || '')}</span>
    </div>`;

  if (!source.ready) {
    html += `<section class="panel manage-panel extension-setup">
      <div class="extension-setup-icon">${svg('package')}</div>
      <div>
        <h2>${t('Set up extension support')}</h2>
        <p>${t('The launcher downloads the reviewed Atlas extension catalog and runs its small Python validation helper. Nothing is installed or started until you choose an extension.')}</p>
        <ul class="extension-requirements">
          <li>${t('Required: 64-bit Python 3.11 or newer on PATH.')}</li>
          <li>${t('Currently only extensions that declare native Windows x64 support can be installed.')}</li>
          <li>${t('The exact catalog, manifest hashes and every artifact are verified before installation.')}</li>
        </ul>
        <div class="head-actions"><button class="btn btn-primary" data-action="extensions-setup">${svg('download')}${t('Download extension catalog')}</button>
        ${!python.found ? `<button class="btn" data-action="extensions-python">${svg('external')}${t('Get Python')}</button>` : ''}</div>
      </div>
    </section>`;
  } else if (!python.found) {
    html += `<div class="extension-warning">${svg('alert')}<div><strong>${t('Python is required')}</strong><p>${esc(python.error || 'Python 3.11 or newer was not found on PATH.')}</p>
      <div class="head-actions"><button class="btn btn-sm" data-action="extensions-python">${svg('external')}${t('Get Python')}</button><button class="btn btn-sm" data-action="extensions-setup">${svg('refresh')}${t('Recheck')}</button></div></div></div>`;
  }

  if (!platform.windowsX64) {
    html += `<div class="extension-info">${svg('info')}<span>${t('The catalog is visible here, but the current extension packages target native Windows x64. Running and installing are disabled on this platform.')}</span></div>`;
  }

  if (state.extensionsError) {
    html += `<div class="extension-warning">${svg('alert')}<div><strong>${t('Catalog warning')}</strong><p>${esc(state.extensionsError)}</p></div></div>`;
  }

  html += extensions.length ? extensions.map((ext) => {
    const busy = state.extensionBusy === ext.id;
    const supportedTarget = Boolean(ext.target) && ext.targetSupported;
    const canAct = source.ready && python.found && platform.windowsX64 && supportedTarget && ext.integrity && ext.installEnabled && ext.status === 'installable';
    const runningNow = ext.running?.status === 'running' || ext.running?.status === 'starting';
    const action = ext.installed ? (ext.updateAvailable ? 'update' : '') : 'install';
    const actionLabel = busy ? t('Working…') : action === 'update' ? `${t('Update to')} ${esc(ext.version)}` : t('Install');
    const installDisabled = !canAct || ext.error || busy || runningNow;
    return `<section class="panel extension-card ${runningNow ? 'is-running' : ''}">
      <div class="extension-head">
        <div class="extension-icon">${svg('package')}</div>
        <div class="extension-title"><h2>${esc(ext.name)}</h2><p>${esc(ext.version)}${ext.license ? ` · ${esc(ext.license)}` : ''}${ext.projectUrl ? ` · ${t('external project')}` : ''}</p></div>
        ${extensionBadge(ext)}
      </div>
      <p class="extension-description">${esc(ext.description)}</p>
      <div class="extension-meta">
        <span class="extension-chip">${esc(extensionSupportText(ext, data))}</span>
        ${ext.trust?.status ? `<span class="extension-chip">${t('Trust')}: ${esc(ext.trust.status)}</span>` : ''}
        ${ext.running?.health ? `<span class="extension-chip ${ext.running.health.ok ? 'is-ok' : 'is-bad'}">${ext.running.health.ok ? t('Healthy') : t('Unhealthy')}</span>` : ''}
        ${ext.error ? `<span class="extension-chip is-bad">${esc(ext.error)}</span>` : ''}
      </div>
      ${ext.installed ? `<div class="extension-installed">${t('Installed')} ${esc(ext.installed.version || '')}${ext.installed.installedAt ? ` · ${esc(timeAgo(ext.installed.installedAt))}` : ''}${ext.installed.mode ? ` · ${esc(ext.installed.mode)}` : ''}</div>` : ''}
      ${!ext.integrity ? `<div class="extension-warning is-compact">${svg('alert')}<div><strong>${t('Manifest check failed')}</strong><p>${esc(ext.error || 'The manifest does not match the catalog hash.')}</p></div></div>` : extensionPolicyWarning(ext)}
      ${!ext.target ? `<p class="extension-blocked">${esc(extensionSupportText(ext, data))}</p>` : ''}
      <div class="head-actions extension-actions">
        ${action ? `<button class="btn btn-primary" data-extension-action="${action}" data-id="${esc(ext.id)}" ${installDisabled ? 'disabled' : ''}>${busy ? svg('refresh') : svg('download')}${actionLabel}</button>` : ''}
        ${ext.installed ? (runningNow
          ? `<button class="btn" data-extension-action="stop" data-id="${esc(ext.id)}" ${busy ? 'disabled' : ''}>${svg('stop')}${t('Stop')}</button>`
          : `<button class="btn" data-extension-action="start" data-id="${esc(ext.id)}" ${!canAct || busy ? 'disabled' : ''}>${svg('play')}${t('Start')}</button>`) : ''}
        ${runningNow && ext.webUrl ? `<button class="btn" data-extension-action="open" data-url="${esc(ext.webUrl)}">${svg('external')}${t('Open')}</button>` : ''}
        ${ext.installed ? `<button class="btn" data-extension-action="logs" data-id="${esc(ext.id)}">${svg('list')}${t('Logs')}</button>` : ''}
        ${ext.installed ? `<button class="btn btn-danger" data-extension-action="uninstall" data-id="${esc(ext.id)}" ${busy ? 'disabled' : ''}>${svg('trash')}${t('Uninstall')}</button>` : ''}
      </div>
    </section>`;
  }).join('') : `<div class="empty-state"><div class="empty-icon">${svg('package')}</div><h3>${t('No extensions found')}</h3><p>${t('The catalog is empty or could not be read.')}</p></div>`;
  root.innerHTML = html;
}

async function promptExtensionPhrase(ext) {
  const phrase = ext.policy?.confirmationPhrase || '';
  return new Promise((resolve) => {
    const close = openModal(`
      <div class="modal-head"><div><p class="eyebrow">${t('Unverified software')}</p><h3>${esc(ext.name)}</h3></div><button class="icon-btn" data-modal-close>${svg('x')}</button></div>
      <p>${t('This package remains unverified. Type the exact acknowledgement phrase from its manifest to continue.')}</p>
      <div class="field"><label for="extension-phrase">${t('Acknowledgement phrase')}</label><input id="extension-phrase" class="input" autocomplete="off" spellcheck="false"></div>
      <div class="modal-actions"><button class="btn" data-modal-close type="button">${t('Cancel')}</button><button class="btn btn-primary" data-extension-confirm type="button">${t('Continue')}</button></div>`);
    const finish = (value) => { close(); resolve(value); };
    const input = $('#extension-phrase');
    const confirm = $('[data-extension-confirm]');
    const check = () => { confirm.disabled = input.value !== phrase; };
    input.addEventListener('input', check);
    check();
    confirm.addEventListener('click', () => { if (input.value === phrase) finish(input.value); });
    setTimeout(() => input.focus(), 30);
  });
}

async function installExtension(ext) {
  if (state.extensionBusy) return;
  const required = ext.policy?.acknowledgementRequired;
  let confirmation = '';
  if (required) {
    confirmation = await promptExtensionPhrase(ext);
    if (!confirmation) return;
  } else {
    const notes = ext.policy?.notes ? `\n\n${ext.policy.notes}` : '';
    const ok = await confirmDialog({
      title: `Install ${ext.name}?`,
      message: `${ext.name} is marked unverified. Installation downloads and verifies every payload, but independent review and clean-machine acceptance have not run.${notes}`,
      confirmLabel: 'Install unverified extension',
    });
    if (!ok) return;
  }
  await runExtensionTask(
    ext.id,
    () => bridge.extensions.install({ id: ext.id, confirmation }),
    `${ext.name} installed`,
    (phrase) => bridge.extensions.install({ id: ext.id, confirmation: phrase }),
  );
}

async function runExtensionTask(id, operation, successMessage, retryWithPhrase = null) {
  state.extensionBusy = id;
  paintExtensions();
  try {
    const response = await operation();
    if (!response?.ok) {
      const message = response?.error?.message || 'The extension operation failed.';
      if (response?.error?.code === 'ACK_REQUIRED' && retryWithPhrase) {
        const ext = state.extensions?.extensions?.find((item) => item.id === id);
        const phrase = ext ? await promptExtensionPhrase(ext) : '';
        if (phrase) {
          state.extensionBusy = '';
          await runExtensionTask(id, () => retryWithPhrase(phrase), successMessage, retryWithPhrase);
          return;
        }
      }
      toast(message, 'error');
      return;
    }
    if (response.data?.status?.extensions) state.extensions = response.data.status;
    else await loadExtensions();
    toast(successMessage);
  } catch (error) {
    toast(errorMessage(error, 'The extension operation failed.'), 'error');
  } finally {
    state.extensionBusy = '';
    if (state.view === 'extensions') paintExtensions();
  }
}

async function handleExtensionAction(action, element) {
  const id = element.dataset.id || '';
  const ext = state.extensions?.extensions?.find((item) => item.id === id);
  if (action === 'open') {
    if (element.dataset.url) openUrl(element.dataset.url);
    return;
  }
  if (action === 'install') { if (ext) installExtension(ext); return; }
  if (action === 'update') { if (ext) installExtension(ext); return; }
  if (action === 'start') {
    let confirmation = '';
    if (ext?.policy?.acknowledgementRequired) {
      confirmation = await promptExtensionPhrase(ext);
      if (!confirmation) return;
    }
    await runExtensionTask(
      id,
      () => bridge.extensions.start({ id, confirmation }),
      `${ext?.name || 'Extension'} started`,
      (phrase) => bridge.extensions.start({ id, confirmation: phrase }),
    );
    return;
  }
  if (action === 'stop') {
    await runExtensionTask(id, () => bridge.extensions.stop({ id }), `${ext?.name || 'Extension'} stopped`);
    return;
  }
  if (action === 'uninstall') {
    const ok = await confirmDialog({
      title: `Uninstall ${ext?.name || 'extension'}?`,
      message: 'The program files are removed. User data, cache and logs are preserved by default.',
      confirmLabel: 'Uninstall',
      tone: 'danger',
    });
    if (!ok) return;
    await runExtensionTask(id, () => bridge.extensions.uninstall({ id }), `${ext?.name || 'Extension'} uninstalled`);
    return;
  }
  if (action === 'logs') {
    const response = await bridge.extensions.logs({ id });
    if (!response?.ok) { toast(response?.error?.message || 'Could not read extension logs.', 'error'); return; }
    const lines = (response.data?.lines || []).join('');
    const files = (response.data?.files || []).map((file) => `${file.name}\n${file.text}`).join('\n\n');
    openModal(`<div class="modal-head"><div><p class="eyebrow">${t('Diagnostics')}</p><h3>${esc(ext?.name || 'Extension')} ${t('logs')}</h3></div><button class="icon-btn" data-modal-close>${svg('x')}</button></div>
      <pre class="extension-log">${esc(lines || files || 'No logs yet.')}</pre>
      <div class="modal-actions"><button class="btn" data-modal-close type="button">${t('Close')}</button></div>`, { wide: true });
  }
}

/* --- Streams ------------------------------------------------------------ */

function mountStreams(force = false) {
  if (force || state.mountedView !== 'streams') {
    state.mountedView = 'streams';
    $('#main').innerHTML = `
      <section class="view" id="streams-view">
        <div class="view-head">
          <div><p class="eyebrow">Catalog and sources</p><h1>Streams</h1>
          <p class="sub">Manage live playlists, EPG sources, local media and internet radio. Changes apply without restarting the server.</p></div>
        </div>
        <div class="stream-tabs" id="stream-tabs">
          <button data-stream-tab="live" class="${state.streamsTab === 'live' ? 'is-active' : ''}">${svg('tv')}Live TV &amp; EPG</button>
          <button data-stream-tab="media" class="${state.streamsTab === 'media' ? 'is-active' : ''}">${svg('radio')}Media &amp; Radio</button>
        </div>
        <div id="streams-content"><div class="manage-loading"><span class="spinner"></span>Loading the server catalog…</div></div>
      </section>`;
  }
  if (!state.streams && !state.streamsLoading) loadStreams();
  else paintStreams();
}

async function safeApi(path) {
  try { return await apiCall(path); } catch (error) { return { __error: errorMessage(error, 'The server request failed.') }; }
}

async function loadStreams() {
  state.streamsLoading = true;
  state.streamsError = '';
  paintStreams();
  const [extra, health, channels, media, radio] = await Promise.all([
    safeApi('/live/extra-sources'),
    safeApi('/live/health'),
    safeApi('/live/channels?include_hidden=1'),
    safeApi('/media'),
    safeApi('/radio'),
  ]);
  const errors = [extra, health, channels, media, radio].filter((item) => item?.__error).map((item) => item.__error);
  state.streams = {
    extra: extra?.__error ? null : extra,
    health: health?.__error ? null : health,
    channels: channels?.__error ? [] : channels?.channels || [],
    media: media?.__error ? null : media,
    radio: radio?.__error ? null : radio,
    error: errors[0] || '',
  };
  state.streamsLoading = false;
  if (state.view === 'streams') paintStreams();
}

function streamsStatsHtml(extra, health) {
  const stats = extra?.stats || {};
  const summary = health?.summary || {};
  return `
    <div class="manage-stats">
      <div class="manage-stat"><strong>${Number(stats.base_channels || 0)}</strong><span>base channels</span></div>
      <div class="manage-stat"><strong>+${Number(stats.extra_backups || 0)}</strong><span>backup mirrors</span></div>
      <div class="manage-stat"><strong>+${Number(stats.extra_channels || 0)}</strong><span>extra channels</span></div>
      <div class="manage-stat"><strong>${Number(summary.ok_count || 0)}</strong><span>healthy streams</span></div>
      <div class="manage-stat is-warn"><strong>${Number(summary.geo_count || 0)}</strong><span>geo-blocked</span></div>
      <div class="manage-stat is-bad"><strong>${Number(summary.dead_count || 0)}</strong><span>offline</span></div>
    </div>`;
}

function presetName(preset) {
  return String(preset.name || preset.title || preset.id || 'Playlist');
}

function isCountryPreset(preset) {
  return /^iptv_org_[a-z]{2}$/i.test(String(preset.id || ''));
}

function builtinRows(extra) {
  const config = extra?.config || {};
  const enabled = new Set(config.enabled_builtins || []);
  const presets = extra?.presets || [];
  const featured = presets.filter((preset) => !isCountryPreset(preset) || enabled.has(preset.id) || preset.enabled);
  return featured.map((preset) => {
    const id = String(preset.id || preset.ID || '');
    const title = presetName(preset);
    const subtitle = preset.subtitle || preset.description || preset.url || (isCountryPreset(preset) ? 'iptv-org country playlist' : preset.kind || '');
    return `<label class="stream-check">
      <input type="checkbox" data-stream-toggle="builtin" data-id="${esc(id)}" ${enabled.has(id) ? 'checked' : ''} />
      <span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></span>
    </label>`;
  }).join('');
}

function countryPresetPicker(extra) {
  const config = extra?.config || {};
  const enabled = new Set(config.enabled_builtins || []);
  const countries = (extra?.presets || []).filter(isCountryPreset);
  if (!countries.length) return '';
  const available = countries.filter((preset) => !enabled.has(preset.id));
  return `
    <div class="country-picker">
      <div class="country-picker-head"><strong>Country playlists</strong><small>${countries.length} countries in the iptv-org catalog · ${countries.length - available.length} enabled</small></div>
      <div class="inline-form">
        <select class="select" id="stream-country-preset" aria-label="Add a country playlist">
          <option value="">Choose a country…</option>
          ${available.map((preset) => `<option value="${esc(preset.id)}">${esc(presetName(preset))}</option>`).join('')}
        </select>
        <button class="btn btn-sm" type="button" data-stream-action="add-country-preset">Add playlist</button>
      </div>
    </div>`;
}

function customSourceRows(extra) {
  const sources = extra?.config?.custom_sources || [];
  if (!sources.length) return '<p class="manage-muted">No custom playlists added yet.</p>';
  return sources.map((source) => `
    <div class="source-row">
      <span class="source-icon">${svg(source.kind === 'file' ? 'folder' : 'link')}</span>
      <div class="source-body"><strong>${esc(source.name || source.file_name || 'Custom playlist')}</strong>
      <small>${esc(source.kind === 'file' ? `Local file · ${source.file_name || ''}` : source.url || '')}</small></div>
      <span class="source-state ${source.enabled === false ? 'is-off' : ''}">${source.enabled === false ? 'off' : 'on'}</span>
      <button class="icon-btn" data-stream-action="remove-source" data-id="${esc(source.id)}" title="Remove playlist">${svg('trash')}</button>
    </div>`).join('');
}

function epgHtml(extra) {
  const config = extra?.config || {};
  const status = extra?.epg_status || {};
  const regions = extra?.epg_regions || [];
  const enabled = new Set(['tr', ...(config.enabled_epg_regions || [])]);
  const regionRows = regions.map((region) => {
    const code = String(region.code || region.Code || region.id || '').toLowerCase();
    const label = region.name || region.label || region.Label || code.toUpperCase();
    const auto = Boolean(region.auto || region.Auto);
    if (code === 'tr') return `<span class="stream-chip is-on">TR · always on</span>`;
    return `<label class="stream-check stream-check-inline"><input type="checkbox" data-stream-toggle="epg-region" data-id="${esc(code)}" ${enabled.has(code) ? 'checked' : ''} />
      <span><strong>${esc(label)}</strong><small>${auto ? 'auto' : 'manual'}</small></span></label>`;
  }).join('');
  const urls = config.custom_epg_urls || [];
  return `
    <section class="panel manage-panel">
      <div class="panel-head"><div><h2 class="panel-title">${svg('calendar')}TV guide (EPG)</h2>
        <p class="panel-sub">${status.channels_matched ? `${Number(status.channels_matched)} channels · ${Number(status.total_programmes || 0)} programmes${status.last_updated ? ` · ${new Date(status.last_updated * 1000).toLocaleString()}` : ''}` : 'No guide fetched yet'}</p></div>
        <button class="btn btn-sm" data-stream-action="refresh-epg">${svg('refresh')}Refresh EPG</button></div>
      <div class="stream-chip-row">${regionRows}</div>
      <div class="source-list">${urls.map((url) => `<div class="source-row"><span class="source-icon">${svg('link')}</span><div class="source-body"><strong>Custom XMLTV</strong><small>${esc(url)}</small></div><button class="icon-btn" data-stream-action="remove-epg" data-url="${esc(url)}">${svg('trash')}</button></div>`).join('') || '<p class="manage-muted">No custom XMLTV URLs.</p>'}</div>
      <form class="inline-form" data-stream-form="add-epg">
        <input class="input mono" id="stream-epg-url" placeholder="https://example.com/guide.xml.gz" />
        <button class="btn btn-sm" type="submit">Add EPG</button>
      </form>
    </section>`;
}

function liveTabHtml() {
  const extra = state.streams?.extra;
  const health = state.streams?.health;
  if (!extra) {
    return `<div class="empty-state"><div class="empty-icon">${svg('tv')}</div><h3>Live catalog unavailable</h3><p>${esc(state.streams?.error || 'Start Atlas Server to manage live streams.')}</p><button class="btn btn-primary" data-action="start">Start server</button></div>`;
  }
  const config = extra.config || {};
  const scheduler = extra.scheduler || {};
  const prefs = extra.prefs || {};
  const channels = state.streams?.channels || [];
  const query = state.channelQuery.trim().toLowerCase();
  const filtered = channels.filter((channel) => !query || `${channel.name || ''} ${channel.group || ''} ${channel.clean_group || ''}`.toLowerCase().includes(query)).slice(0, 80);
  return `
    ${streamsStatsHtml(extra, health)}
    <div class="manage-toolbar">
      <button class="btn" data-stream-action="reload">${svg('refresh')}Refresh playlists</button>
      <button class="btn" data-stream-action="health-check">${svg('activity')}Check stream health</button>
      <span class="manage-toolbar-note">${health?.summary?.running ? `Checking ${Number(health.summary.checked || 0)} / ${Number(health.summary.total || 0)}…` : `${Number(prefs.total_overrides || 0)} ${t('channel overrides')} · ${Number(prefs.pinned_count || 0)} ${t('pinned')}`}</span>
    </div>
    <div class="manage-columns">
      <div class="manage-column">
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">Public free-to-air playlists</h2><p class="panel-sub">Curated open lists. Toggle to merge backups into the live catalog.</p></div></div>
          <div class="stream-check-list">${builtinRows(extra)}</div>
          ${countryPresetPicker(extra)}
        </section>
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">Custom M3U playlists</h2><p class="panel-sub">Remote URLs or a local .m3u file up to 6 MB.</p></div></div>
          <div class="source-list">${customSourceRows(extra)}</div>
          <form class="inline-form" data-stream-form="add-source">
            <input class="input" id="stream-source-name" placeholder="Label (optional)" />
            <input class="input mono" id="stream-source-url" placeholder="https://example.com/list.m3u" />
            <button class="btn btn-sm" type="submit">Add URL</button>
            <button class="btn btn-sm" type="button" data-stream-action="import-playlist">${svg('folder')}Import .m3u</button>
          </form>
        </section>
        ${epgHtml(extra)}
      </div>
      <div class="manage-column">
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">Catalog and schedule</h2><p class="panel-sub">Refresh cadence for playlists and guides.</p></div></div>
          <div class="setting-toggle"><div class="toggle-copy"><div class="toggle-title">Add unmatched new channels</div><div class="toggle-desc">Off attaches extra playlists as backup sources only.</div></div>
            <label class="toggle"><input type="checkbox" data-stream-toggle="include-new" ${config.include_new_channels !== false ? 'checked' : ''}/><span class="switch"></span></label></div>
          <div class="field-grid" style="margin-top:14px">
            <div class="field"><label for="stream-schedule">Auto-refresh</label>
              <select class="select" id="stream-schedule">
                ${[0, 6, 12, 24].map((hours) => `<option value="${hours}" ${Number(config.auto_refresh_hours || 0) === hours ? 'selected' : ''}>${hours === 0 ? 'Off' : `Every ${hours}h`}</option>`).join('')}
              </select></div>
            <div class="field"><label>After refresh</label>
              <label class="stream-check stream-check-inline"><input type="checkbox" id="stream-auto-health" ${config.auto_health_check ? 'checked' : ''}/><span><strong>Health check</strong><small>Scan streams after each refresh</small></span></label></div>
          </div>
          <div class="manage-toolbar"><button class="btn btn-sm btn-primary" data-stream-action="save-schedule">Save schedule</button>
          <span class="manage-toolbar-note">${scheduler.enabled ? `Next ${scheduler.next_run_at ? new Date(scheduler.next_run_at * 1000).toLocaleString() : 'scheduled'}` : 'Schedule is off'}</span></div>
        </section>
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">Channels</h2><p class="panel-sub">${prefs.favorite_count || 0} ${t('favorites')} · ${prefs.hidden_count || 0} ${t('hidden')} · ${prefs.renamed_count || 0} ${t('renamed')}</p></div>
            <button class="btn btn-sm" data-stream-action="bulk" data-id="reset_all">Reset overrides</button></div>
          <div class="manage-toolbar">
            <div class="search manage-search">${svg('search')}<input id="channel-search" placeholder="Search channels…" value="${esc(state.channelQuery)}" /></div>
            <button class="btn btn-sm" data-stream-action="bulk" data-id="hide_geo">Hide geo</button>
            <button class="btn btn-sm" data-stream-action="bulk" data-id="hide_dead">Hide dead</button>
            <button class="btn btn-sm" data-stream-action="bulk" data-id="unhide_all">Unhide all</button>
          </div>
          <div class="channel-list">${filtered.length ? filtered.map(channelRow).join('') : '<p class="manage-muted">No channels match that search.</p>'}</div>
        </section>
      </div>
    </div>`;
}

function channelRow(channel) {
  const name = channel.custom_name || channel.name || channel.id;
  const group = channel.custom_group || channel.clean_group || channel.group || '';
  return `<div class="channel-row">
    <span class="channel-fav ${channel.favorite ? 'is-on' : ''}" data-stream-action="toggle-fav" data-id="${esc(channel.id)}" title="Favorite">★</span>
    <div class="channel-body"><strong>${esc(name)}</strong><small>${esc(group)}${channel.hidden ? ' · hidden' : ''}${channel.preferred_source ? ' · pinned' : ''}</small></div>
    <button class="icon-btn" data-stream-action="edit-channel" data-id="${esc(channel.id)}" title="Rename or hide">${svg('settings')}</button>
    <button class="icon-btn" data-stream-action="channel-sources" data-id="${esc(channel.id)}" title="Choose stream source">${svg('link')}</button>
    <button class="icon-btn ${channel.hidden ? 'is-active' : ''}" data-stream-action="toggle-hidden" data-id="${esc(channel.id)}" title="Hide channel">${svg(channel.hidden ? 'x' : 'check')}</button>
  </div>`;
}

function mediaTabHtml() {
  const media = state.streams?.media || { items: [] };
  const radio = state.streams?.radio || { stations: [] };
  const items = media.items || [];
  const stations = radio.stations || [];
  const catalog = radio.catalog || {};
  return `
    <div class="manage-stats">
      <div class="manage-stat"><strong>${Number(media.audio_count || 0)}</strong><span>${t(Number(media.audio_count || 0) === 1 ? 'audio file' : 'audio files')}</span></div>
      <div class="manage-stat"><strong>${Number(media.video_count || 0)}</strong><span>${t(Number(media.video_count || 0) === 1 ? 'video file' : 'video files')}</span></div>
      <div class="manage-stat"><strong>${formatBytes(media.total_bytes || 0)}</strong><span>local media</span></div>
      <div class="manage-stat"><strong>${Number(radio.enabled_count || 0)}</strong><span>radio enabled</span></div>
      <div class="manage-stat"><strong>${Number(catalog.station_count || stations.length || 0)}</strong><span>catalog stations</span></div>
    </div>
    <div class="manage-columns">
      <div class="manage-column">
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">${svg('film')}Local media &amp; music</h2><p class="panel-sub">Served with HTTP range seeking at /media.m3u.</p></div>
            <div class="head-actions"><button class="btn btn-sm" data-stream-action="import-media-dir" title="Hard-link a music or video folder into the media library">${svg('folder')}Import folder</button>
            <button class="btn btn-sm btn-primary" data-stream-action="upload-media">${svg('download')}Import files</button></div></div>
          <div class="source-list">${items.length ? items.map((item) => `<div class="source-row"><span class="source-icon">${svg(item.kind === 'audio' ? 'radio' : 'film')}</span><div class="source-body"><strong>${esc(item.name)}</strong><small>${item.kind || 'media'} · ${formatBytes(item.size_bytes || 0)}</small></div><button class="icon-btn" data-stream-action="delete-media" data-id="${esc(item.id)}">${svg('trash')}</button></div>`).join('') : '<p class="manage-muted">No local media yet. Import MP3, FLAC, OGG, Opus, MP4 or MKV files.</p>'}</div>
          ${media.extra_dir ? `<p class="manage-muted">Extra read-only folder: <code>${esc(media.extra_dir)}</code></p>` : ''}
          <div class="manage-toolbar"><button class="btn btn-sm" data-open="${esc(media.playlist_url || '')}">${svg('external')}Open media playlist</button></div>
        </section>
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">${svg('radio')}Internet radio</h2><p class="panel-sub">Radio Browser catalog, cached for six hours.</p></div></div>
          <div class="inline-form">
            <input class="input mono" id="radio-country" value="${esc(catalog.country || settings().radioCountry || 'TR')}" maxlength="2" style="max-width:90px" />
            <button class="btn btn-sm" data-stream-action="radio-country">Apply country</button>
            <button class="btn btn-sm" data-stream-action="radio-refresh">${svg('refresh')}Refresh catalog</button>
          </div>
          <div class="inline-form">
            <input class="input" id="radio-query" placeholder="Search stations worldwide…" value="${esc(state.radioQuery)}" />
            <button class="btn btn-sm" data-stream-action="radio-search">${svg('search')}Search</button>
          </div>
          ${state.radioResults ? `<div class="source-list">${state.radioResults.length ? state.radioResults.map((station) => `<div class="source-row"><div class="source-body"><strong>${esc(station.name)}</strong><small>${esc([station.country, station.genre, station.codec, station.bitrate ? `${station.bitrate} kbps` : ''].filter(Boolean).join(' · '))}</small></div><button class="btn btn-sm" data-stream-action="radio-play" data-id="${esc(station.stationuuid || station.id)}" data-url="${esc(station.url || station.url_resolved || '')}">${svg('play')}Play</button><button class="btn btn-sm" data-stream-action="radio-import" data-id="${esc(station.stationuuid || station.id)}">Add</button></div>`).join('') : '<p class="manage-muted">No stations matched that search.</p>'}</div>` : ''}
          <form class="inline-form" data-stream-form="add-radio">
            <input class="input" id="radio-name" placeholder="Station name" />
            <input class="input mono" id="radio-url" placeholder="https://stream.example/radio.mp3" />
            <button class="btn btn-sm" type="submit">Add station</button>
          </form>
          <div class="source-list">${stations.slice(0, 100).map((station) => `<div class="source-row"><span class="source-icon">${svg('radio')}</span><div class="source-body"><strong>${esc(station.name)}</strong><small>${esc([station.country, station.genre, station.codec].filter(Boolean).join(' · '))}</small></div><button class="icon-btn" data-stream-action="radio-play" data-id="${esc(station.stationuuid || station.uuid || '')}" data-url="${esc(station.url || '')}" title="Play station and report the click">${svg('play')}</button><button class="btn btn-sm" data-stream-action="radio-toggle" data-id="${esc(station.id)}" data-enabled="${station.enabled ? '0' : '1'}">${station.enabled ? 'Hide' : 'Enable'}</button><button class="icon-btn" data-stream-action="radio-delete" data-id="${esc(station.id)}">${svg('trash')}</button></div>`).join('') || '<p class="manage-muted">No saved stations.</p>'}</div>
        </section>
      </div>
      <div class="manage-column">
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">Radio directory</h2><p class="panel-sub">Station catalogue metadata.</p></div></div>
          <div class="kv"><span>Country</span><span>${esc(catalog.country || settings().radioCountry || 'TR')}</span></div>
          <div class="kv"><span>Cached stations</span><span>${Number(catalog.station_count || 0)}</span></div>
          <div class="kv"><span>Last refresh</span><span>${catalog.refreshed_at ? new Date(catalog.refreshed_at * 1000).toLocaleString() : 'not yet'}</span></div>
          <div class="manage-toolbar"><button class="btn btn-sm" data-open="${esc(radio.playlist_url || '')}">${svg('external')}Open radio playlist</button></div>
        </section>
        <section class="panel manage-panel">
          <div class="panel-head"><div><h2 class="panel-title">Quick actions</h2><p class="panel-sub">Open the generated playlists in a player or browser.</p></div></div>
          <div class="link-list">
            <button data-open="${esc(media.playlist_url || '')}">Media playlist ${svg('arrowUpRight')}</button>
            <button data-open="${esc(radio.playlist_url || '')}">Radio playlist ${svg('arrowUpRight')}</button>
            <button data-open="${esc(snap().localUrl)}">Open Web UI ${svg('arrowUpRight')}</button>
          </div>
        </section>
      </div>
    </div>`;
}

function paintStreams() {
  const root = $('#streams-content');
  if (!root) return;
  if (state.streamsLoading) {
    root.innerHTML = '<div class="manage-loading"><span class="spinner"></span>Loading the server catalog…</div>';
    return;
  }
  root.innerHTML = state.streamsTab === 'live' ? liveTabHtml() : mediaTabHtml();
  const search = $('#channel-search');
  if (search) {
    search.addEventListener('input', () => {
      state.channelQuery = search.value;
      const list = $('.channel-list');
      if (!list) return;
      const query = search.value.trim().toLowerCase();
      const channels = (state.streams?.channels || []).filter((channel) => !query || `${channel.name || ''} ${channel.group || ''} ${channel.clean_group || ''}`.toLowerCase().includes(query)).slice(0, 80);
      list.innerHTML = channels.length ? channels.map(channelRow).join('') : '<p class="manage-muted">No channels match that search.</p>';
    });
  }
}

function currentSourcesConfig() {
  return { ...(state.streams?.extra?.config || {}) };
}

async function saveSourcesConfig(config, message = 'Playlists updated') {
  const response = await apiCall('/live/extra-sources', 'PUT', config);
  if (state.streams) {
    state.streams.extra = { ...(state.streams.extra || {}), ...response, config: response?.config || config };
  }
  state.streamsLoading = false;
  if (state.view === 'streams') paintStreams();
  toast(message);
}

async function handleStreamAction(action, element) {
  const id = element.dataset.id || '';
  const run = async (path, method = 'GET', body = null) => {
    const response = await apiCall(path, method, body);
    await loadStreams();
    return response;
  };
  try {
    if (action === 'reload') {
      await run('/live/reload', 'POST');
      toast('Playlists reloaded');
    } else if (action === 'health-check') {
      await apiCall('/live/health/check?force=1', 'POST');
      toast('Background health check started');
      await loadStreams();
    } else if (action === 'import-playlist') {
      const result = await bridge.importPlaylist();
      if (result?.imported) {
        await loadStreams();
        toast('Playlist imported');
      }
    } else if (action === 'add-country-preset') {
      const presetId = String($('#stream-country-preset')?.value || '');
      if (!presetId) { toast('Choose a country first.', 'warn'); return; }
      const config = currentSourcesConfig();
      config.enabled_builtins = [...new Set([...(config.enabled_builtins || []), presetId])];
      await saveSourcesConfig(config, 'Country playlist enabled');
    } else if (action === 'remove-source') {
      await apiCall(`/live/extra-sources/${encodeURIComponent(id)}`, 'DELETE');
      await loadStreams();
      toast('Playlist removed');
    } else if (action === 'refresh-epg') {
      await run('/live/epg/refresh', 'POST');
      toast('EPG refreshed');
    } else if (action === 'remove-epg') {
      const config = currentSourcesConfig();
      config.custom_epg_urls = (config.custom_epg_urls || []).filter((url) => url !== element.dataset.url);
      await saveSourcesConfig(config, 'EPG source removed');
    } else if (action === 'save-schedule') {
      const config = currentSourcesConfig();
      config.auto_refresh_hours = Number($('#stream-schedule')?.value || 0);
      config.auto_health_check = Boolean($('#stream-auto-health')?.checked);
      await saveSourcesConfig(config, 'Refresh schedule saved');
    } else if (action === 'bulk') {
      await apiCall('/live/prefs/bulk', 'POST', { action: id });
      await loadStreams();
      toast('Channel overrides updated');
    } else if (action === 'toggle-fav' || action === 'toggle-hidden') {
      const channel = (state.streams?.channels || []).find((item) => item.id === id);
      if (!channel) return;
      await apiCall(`/live/prefs/${encodeURIComponent(id)}`, 'PUT', {
        favorite: action === 'toggle-fav' ? !channel.favorite : Boolean(channel.favorite),
        hidden: action === 'toggle-hidden' ? !channel.hidden : Boolean(channel.hidden),
        custom_name: channel.custom_name || '',
        custom_group: channel.custom_group || '',
        preferred_source: channel.preferred_source || '',
      });
      await loadStreams();
      toast(action === 'toggle-fav' ? 'Favorites updated' : 'Channel visibility updated');
    } else if (action === 'edit-channel') {
      const channel = (state.streams?.channels || []).find((item) => item.id === id);
      if (!channel) return;
      openModal(`
        <div class="modal-head"><div><p class="eyebrow">Channel override</p><h3>${esc(channel.name || channel.id)}</h3></div><button class="icon-btn" data-modal-close>${svg('x')}</button></div>
        <form data-stream-form="edit-channel" data-id="${esc(id)}">
          <div class="field"><label>Custom name</label><input class="input" id="channel-custom-name" value="${esc(channel.custom_name || '')}" placeholder="${esc(channel.name || '')}" /></div>
          <div class="field"><label>Custom group</label><input class="input" id="channel-custom-group" value="${esc(channel.custom_group || '')}" placeholder="${esc(channel.clean_group || channel.group || '')}" /></div>
          <div class="modal-actions"><button class="btn" type="button" data-modal-close>Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
        </form>`);
    } else if (action === 'channel-sources') {
      const response = await apiCall(`/live/sources/${encodeURIComponent(id)}`);
      const sources = response?.sources || [];
      openModal(`
        <div class="modal-head"><div><p class="eyebrow">Per-channel source</p><h3>${esc(response?.name || id)}</h3></div><button class="icon-btn" data-modal-close>${svg('x')}</button></div>
        <p class="hint">The pinned source is what every player receives. Automatic uses the server's health-based selection.</p>
        <div class="source-list">${sources.map((source) => `<div class="source-row"><div class="source-body"><strong>${esc(source.label || 'Stream')}</strong><small>${esc(source.url || '')}</small></div><button class="btn btn-sm ${source.pinned ? 'btn-primary' : ''}" data-stream-action="pin-source" data-id="${esc(id)}" data-url="${esc(source.url || '')}">${source.pinned ? 'Pinned' : 'Pin'}</button></div>`).join('') || '<p class="manage-muted">No sources are known for this channel yet.</p>'}</div>
        <div class="modal-actions"><button class="btn" data-stream-action="pin-source" data-id="${esc(id)}" data-url="">Automatic</button><button class="btn btn-primary" data-modal-close>Close</button></div>`);
    } else if (action === 'pin-source') {
      await apiCall(`/live/prefs/${encodeURIComponent(id)}`, 'PUT', { preferred_source: element.dataset.url || '' });
      $('#modal-root').innerHTML = '';
      await loadStreams();
      toast('Channel source updated');
    } else if (action === 'upload-media') {
      const result = await bridge.uploadMedia();
      if (result?.uploaded) {
        await loadStreams();
        toast(`${result.uploaded} media file${result.uploaded === 1 ? '' : 's'} imported`);
      }
    } else if (action === 'import-media-dir') {
      const result = await bridge.importMediaDir();
      if (result?.imported) {
        await loadStreams();
        toast(`${result.imported} media file${result.imported === 1 ? '' : 's'} linked${result.skipped ? ` · ${result.skipped} skipped` : ''}`);
      } else if (result?.skipped) {
        toast('No new files were linked. Files on another drive cannot be hard-linked.', 'warn');
      }
    } else if (action === 'delete-media') {
      await apiCall(`/media/${encodeURIComponent(id)}`, 'DELETE');
      await loadStreams();
      toast('Media deleted');
    } else if (action === 'radio-country') {
      const country = String($('#radio-country')?.value || 'TR').trim().toUpperCase() || 'TR';
      await apiCall('/radio/country', 'PUT', { country });
      await loadStreams();
      toast(`Radio catalog set to ${country}`);
    } else if (action === 'radio-refresh') {
      await apiCall('/radio/catalog/refresh', 'POST');
      await loadStreams();
      toast('Radio catalog refreshed');
    } else if (action === 'radio-search') {
      state.radioQuery = String($('#radio-query')?.value || '').trim();
      const response = await apiCall(`/radio/browse?q=${encodeURIComponent(state.radioQuery)}&limit=30`);
      state.radioResults = response?.stations || [];
      paintStreams();
    } else if (action === 'radio-play') {
      const uuid = element.dataset.id;
      const url = element.dataset.url;
      if (uuid) apiCall(`/radio/click/${encodeURIComponent(uuid)}`, 'POST').catch(() => {});
      if (url) openUrl(url);
      else toast('This station has no direct stream URL yet.', 'warn');
    } else if (action === 'radio-import') {
      await apiCall(`/radio/import/${encodeURIComponent(id)}`, 'POST');
      await loadStreams();
      toast('Station added to your list');
    } else if (action === 'radio-toggle') {
      await apiCall(`/radio/${encodeURIComponent(id)}`, 'PUT', { enabled: element.dataset.enabled === '1' });
      await loadStreams();
    } else if (action === 'radio-delete') {
      await apiCall(`/radio/${encodeURIComponent(id)}`, 'DELETE');
      await loadStreams();
      toast('Station removed');
    }
  } catch (error) {
    toast(errorMessage(error, 'That catalog action failed.'), 'error');
  }
}

async function handleStreamToggle(element) {
  const kind = element.dataset.streamToggle;
  const config = currentSourcesConfig();
  try {
    if (kind === 'builtin') {
      const id = element.dataset.id;
      const set = new Set(config.enabled_builtins || []);
      if (element.checked) set.add(id); else set.delete(id);
      config.enabled_builtins = [...set];
      await saveSourcesConfig(config, 'Playlist toggled');
    } else if (kind === 'include-new') {
      config.include_new_channels = element.checked;
      await saveSourcesConfig(config, 'Catalog mode saved');
    } else if (kind === 'epg-region') {
      const id = element.dataset.id;
      const set = new Set(config.enabled_epg_regions || []);
      if (element.checked) set.add(id); else set.delete(id);
      config.enabled_epg_regions = [...set];
      await saveSourcesConfig(config, 'EPG regions updated');
    }
  } catch (error) {
    toast(errorMessage(error, 'Could not save that toggle.'), 'error');
    await loadStreams();
  }
}

async function handleStreamForm(form) {
  const type = form.dataset.streamForm;
  try {
    if (type === 'add-source') {
      const url = String($('#stream-source-url')?.value || '').trim();
      const name = String($('#stream-source-name')?.value || '').trim();
      if (!/^https?:\/\//i.test(url)) { toast('Enter an http:// or https:// playlist URL.', 'error'); return; }
      const config = currentSourcesConfig();
      config.custom_sources = [...(config.custom_sources || []), {
        id: `custom-${Date.now()}`, name: name || url.split('/').pop() || 'Custom M3U', kind: 'url', url, enabled: true,
      }];
      await saveSourcesConfig(config, 'Playlist added');
    } else if (type === 'add-epg') {
      const url = String($('#stream-epg-url')?.value || '').trim();
      if (!/^https?:\/\//i.test(url)) { toast('Enter an http:// or https:// XMLTV URL.', 'error'); return; }
      const config = currentSourcesConfig();
      config.custom_epg_urls = [...new Set([...(config.custom_epg_urls || []), url])];
      await saveSourcesConfig(config, 'EPG source added');
    } else if (type === 'add-radio') {
      const name = String($('#radio-name')?.value || '').trim();
      const url = String($('#radio-url')?.value || '').trim();
      if (!name || !/^https?:\/\//i.test(url)) { toast('Enter a station name and a valid stream URL.', 'error'); return; }
      await apiCall('/radio', 'POST', { name, url, genre: '', country: settings().radioCountry || 'TR' });
      await loadStreams();
      toast('Station added');
    } else if (type === 'edit-channel') {
      const id = form.dataset.id;
      const channel = (state.streams?.channels || []).find((item) => item.id === id) || {};
      await apiCall(`/live/prefs/${encodeURIComponent(id)}`, 'PUT', {
        favorite: Boolean(channel.favorite),
        hidden: Boolean(channel.hidden),
        custom_name: String($('#channel-custom-name')?.value || '').trim(),
        custom_group: String($('#channel-custom-group')?.value || '').trim(),
        preferred_source: channel.preferred_source || '',
      });
      $('#modal-root').innerHTML = '';
      await loadStreams();
      toast('Channel updated');
    }
  } catch (error) {
    toast(errorMessage(error, 'Could not save that change.'), 'error');
  }
}



function paintSecurityPanels() {
  const statsRoot = $('#settings-stats');
  if (statsRoot) {
    const stats = snap().stats || {};
    statsRoot.innerHTML = `
      <div class="kv"><span>Total starts</span><span>${Number(stats.totalStarts || 0)}</span></div>
      <div class="kv"><span>Automatic recoveries</span><span>${Number(stats.crashRecoveryCount || 0)}</span></div>
      <div class="kv"><span>Last start</span><span>${stats.lastStartAt ? new Date(stats.lastStartAt).toLocaleString() : 'never'}</span></div>
      <div class="kv"><span>Last crash</span><span>${stats.lastCrashAt ? new Date(stats.lastCrashAt).toLocaleString() : 'none'}</span></div>
      ${snap().battery ? `<div class="kv"><span>Battery</span><span>${Number(snap().battery.percent)}% · ${snap().battery.charging ? 'charging' : 'on battery'}${settings().batteryGuard !== false && snap().battery.percent <= 15 && !snap().battery.charging ? ' · wake lock released' : ''}</span></div>` : ''}`;
  }
  const mdnsNote = $('#settings-mdns-state');
  if (mdnsNote) {
    const mdns = snap().mdns || {};
    const draft = state.draft || {};
    mdnsNote.textContent = draft.mdnsEnabled
      ? mdns.active ? ` · advertising as ${mdns.name}` : ' · starts with the server'
      : ' · advertisement off';
  }
  const certRoot = $('#settings-cert');
  if (certRoot) {
    const cert = snap().security?.certificate;
    const proxy = snap().security?.proxy;
    if (!cert?.exists) {
      certRoot.innerHTML = `<div class="cert-empty">${svg('shield')}<div><strong>No certificate yet</strong><span>A self-signed ECDSA certificate is created when you enable HTTPS and save.</span></div></div>`;
    } else {
      certRoot.innerHTML = `
        <div class="cert-line"><span>Fingerprint</span><code>${esc(cert.fingerprint || '—')}</code></div>
        <div class="cert-line"><span>Valid until</span><span>${esc(cert.validTo || '—')}${cert.expired ? ' · expired' : ''}</span></div>
        <div class="cert-line"><span>Addresses</span><code class="cert-san">${esc(cert.san || '—')}</code></div>
        <div class="cert-line"><span>Proxy</span><span>${proxy?.active ? `listening on ${esc(proxy.host)}:${esc(proxy.port)}${proxy.tls ? ' (TLS)' : ''}` : 'not running'}</span></div>`;
    }
  }
}

function randomPassword(length = 20) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((value) => alphabet[value % alphabet.length]).join('');
}

function randomToken(length = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('').slice(0, length);
}

async function handleSecurityAction(action, element) {
  try {
    if (action === 'generate-password') {
      const field = $('#set-authPassword');
      if (field) {
        field.value = randomPassword();
        field.type = 'text';
        state.draft.authPassword = field.value;
        markDirty();
        field.focus();
        field.select();
        toast('New password generated — save to apply it');
      }
    } else if (action === 'generate-admin-token') {
      const field = $('#set-adminToken');
      if (field) {
        field.value = randomToken(32);
        field.type = 'text';
        state.draft.adminToken = field.value;
        markDirty();
        toast('New admin token generated — save to apply it');
      }
    } else if (action === 'cert-regenerate') {
      const ok = await confirmDialog({
        title: 'Regenerate the TLS certificate?',
        message: 'Players that trusted the old fingerprint will have to trust the new one. The certificate covers every current LAN address.',
        confirmLabel: 'Regenerate',
      });
      if (!ok) return;
      const info = await bridge.regenerateCert();
      state.snapshot = await bridge.getSnapshot();
      paintSecurityPanels();
      toast(info?.exists ? 'Certificate regenerated' : 'Certificate generation failed');
    } else if (action === 'cert-export') {
      const result = await bridge.exportCert();
      if (result?.saved) toast('Certificate exported');
    } else if (action === 'cert-import') {
      const result = await bridge.importCert();
      if (result?.imported) {
        state.snapshot = await bridge.getSnapshot();
        paintSecurityPanels();
        toast('Certificate imported');
      }
    } else if (action === 'backup-export') {
      const includeCredentials = await confirmDialog({
        title: 'Include passwords in the backup?',
        message: 'The backup bundle can carry your LAN username, password and tokens so a new computer starts with the same sign-in. Only do this on a drive you trust.',
        confirmLabel: 'Include credentials',
      });
      const result = await bridge.backupExport({ includeCredentials });
      if (result?.saved) toast('Backup exported');
    } else if (action === 'backup-restore') {
      const ok = await confirmDialog({
        title: 'Restore a backup?',
        message: 'The selected bundle replaces the server library, channel preferences and launcher settings on this computer.',
        confirmLabel: 'Choose backup',
      });
      if (!ok) return;
      const result = await bridge.backupRestore();
      if (result?.restored) {
        state.snapshot = await bridge.getSnapshot();
        applySnapshot(state.snapshot);
        toast('Backup restored');
      }
    } else if (action === 'reset-stats') {
      const ok = await confirmDialog({
        title: 'Reset launcher counters?',
        message: 'Start and automatic-recovery counters return to zero. Nothing else changes.',
        confirmLabel: 'Reset',
      });
      if (!ok) return;
      state.snapshot = await bridge.resetStats();
      applySnapshot(state.snapshot);
      toast('Counters reset');
    }
  } catch (error) {
    toast(errorMessage(error, 'That security action failed.'), 'error');
  }
}

/* ------------------------------------------------------------------------ */
/* Global event wiring                                                      */
/* ------------------------------------------------------------------------ */

document.addEventListener('click', async (event) => {
  const wizardButton = event.target.closest('[data-wizard]');
  if (wizardButton) {
    const action = wizardButton.dataset.wizard;
    if (action === 'next') wizardNext();
    else if (action === 'back') wizardBack();
    else if (action === 'close') closeWizard();
    else if (action === 'browse') pickWizardDirectory();
    else if (action === 'install') runInstall();
    else if (action === 'skip') skipSetup();
    else if (action === 'finish') {
      closeWizardAfterSetup();
    } else if (action === 'open-ui') {
      if (isPreview) toast('Preview mode uses sample endpoints.', 'warn');
      else openUrl(state.wizard?.result?.localUrl || snap().localUrl);
    }
    return;
  }

  const streamTab = event.target.closest('[data-stream-tab]');
  if (streamTab) {
    state.streamsTab = streamTab.dataset.streamTab;
    $$('#stream-tabs [data-stream-tab]').forEach((button) => button.classList.toggle('is-active', button === streamTab));
    paintStreams();
    return;
  }

  const streamAction = event.target.closest('[data-stream-action]');
  if (streamAction) {
    event.preventDefault();
    handleStreamAction(streamAction.dataset.streamAction, streamAction);
    return;
  }

  const accent = event.target.closest('[data-accent-choice]');
  if (accent) {
    event.preventDefault();
    state.draft.accent = accent.dataset.accentChoice;
    $$('.accent-swatch').forEach((button) => button.classList.toggle('is-active', button === accent));
    applyAppearance();
    markDirty();
    return;
  }

  const qrButton = event.target.closest('[data-qr]');
  if (qrButton) {
    event.preventDefault();
    showQrDialog(qrButton.dataset.qr, qrButton.dataset.qrLabel || 'Atlas endpoint');
    return;
  }

  const extensionEl = event.target.closest('[data-extension-action]');
  if (extensionEl) {
    event.preventDefault();
    handleExtensionAction(extensionEl.dataset.extensionAction, extensionEl);
    return;
  }

  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;
    event.preventDefault();
    switch (action) {
      case 'start':
        startServer();
        break;
      case 'stop':
        stopServer();
        break;
      case 'restart':
        restartServer();
        break;
      case 'check-update':
        checkForUpdates();
        break;
      case 'install-update':
        installUpdate();
        break;
      case 'reinstall':
        installUpdate();
        break;
      case 'open-local':
        if (isRunning()) openUrl(snap().localUrl);
        else toast('Start the server first.', 'warn');
        break;
      case 'open-lan':
        openUrl(primaryLanUrl());
        break;
      case 'open-server-release':
        openUrl(snap().latest?.releaseUrl || 'https://github.com/Deniz-1114/atlas-server/releases');
        break;
      case 'open-launcher-release':
        openUrl(snap().launcherUpdate?.url || 'https://github.com/Deniz-1114/atlas-launcher/releases');
        break;
      case 'view-urls':
        switchView('urls');
        break;
      case 'view-logs':
        switchView('logs');
        break;
      case 'open-setup':
        openWizard({ firstRun: false });
        break;
      case 'pick-data-dir':
        pickDataDir();
        break;
      case 'open-data-dir':
        if (isPreview) toast('The data folder only exists in the desktop app.', 'warn');
        else bridge.openDataDir().catch(() => toast('Could not open the folder.', 'error'));
        break;
      case 'reveal-logs':
        if (isPreview) toast('The log file only exists in the desktop app.', 'warn');
        else bridge.revealLogFile().catch(() => toast('Could not reveal the log file.', 'error'));
        break;
      case 'export-logs':
        exportLogs();
        break;
      case 'clear-logs':
        clearLogs();
        break;
      case 'copy-visible-logs':
        copyVisibleLogs();
        break;
      case 'copy-all-urls':
        copyAllUrls();
        break;
      case 'export-urls':
        exportUrls();
        break;
      case 'reset-url-filters':
        resetUrlFilters();
        break;
      case 'save-settings':
        saveSettings();
        break;
      case 'reveal-secret': {
        const field = document.getElementById(actionEl.dataset.target);
        if (field) field.type = field.type === 'password' ? 'text' : 'password';
        break;
      }
      case 'generate-password':
      case 'generate-admin-token':
      case 'cert-regenerate':
      case 'cert-export':
      case 'cert-import':
      case 'backup-export':
      case 'backup-restore':
      case 'reset-stats':
        handleSecurityAction(action, actionEl);
        break;
      case 'clients-refresh':
        state.clients = null;
        loadClients();
        break;
      case 'clients-clear':
        clearClients();
        break;
      case 'view-streams':
        switchView('streams');
        break;
      case 'extensions-setup':
        loadExtensions({ setup: true, force: false });
        break;
      case 'extensions-refresh':
        loadExtensions({ setup: true, force: true });
        break;
      case 'extensions-open-repo':
        openUrl(state.extensions?.repositoryUrl || 'https://github.com/Deniz-1114/atlas-extensions');
        break;
      case 'extensions-python':
        openUrl('https://www.python.org/downloads/windows/');
        break;
      case 'toggle-theme': {
        state.draft.themeMode = (state.draft.themeMode === 'light' ? 'dark' : 'light');
        applyAppearance();
        const select = $('#set-themeMode');
        if (select) select.value = state.draft.themeMode;
        markDirty();
        break;
      }
      case 'discard-settings':
        discardDraft();
        break;
      case 'quit':
        quitApp();
        break;
      default:
        break;
    }
    return;
  }

  const copyEl = event.target.closest('[data-copy]');
  if (copyEl) {
    event.preventDefault();
    copy(copyEl.dataset.copy);
    return;
  }

  const openEl = event.target.closest('[data-open]');
  if (openEl) {
    event.preventDefault();
    openUrl(openEl.dataset.open);
  }
});

document.addEventListener('change', (event) => {
  const toggle = event.target.closest('[data-stream-toggle]');
  if (toggle) handleStreamToggle(toggle);
});

document.addEventListener('submit', (event) => {
  const form = event.target.closest('[data-stream-form]');
  if (!form) return;
  event.preventDefault();
  handleStreamForm(form);
});

async function clearClients() {
  const ok = await confirmDialog({
    title: 'Clear the client list?',
    message: 'Players stay connected; only the launcher history is reset.',
    confirmLabel: 'Clear',
    tone: 'danger',
  });
  if (!ok) return;
  try {
    await apiCall('/clients?reset=1', 'POST');
    state.clients = null;
    await loadClients();
    toast('Client list cleared');
  } catch (error) {
    toast(errorMessage(error, 'Could not clear the client list.'), 'error');
  }
}

function dpadFocusables() {
  return $$('#main button:not([disabled]), #main [href], #main input:not([disabled]), #main select:not([disabled]), #main textarea:not([disabled]), .rail-btn')
    .filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 2 && rect.height > 2 && !element.closest('[hidden]');
    });
}

function moveDpadFocus(event, direction) {
  const active = document.activeElement;
  if (!active || active === document.body || !active.getBoundingClientRect) return false;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName)) return false;
  if (!active.matches('button, [href], [tabindex]')) return false;
  const origin = active.getBoundingClientRect();
  const ox = origin.left + origin.width / 2;
  const oy = origin.top + origin.height / 2;
  let best = null;
  let bestScore = Infinity;
  for (const candidate of dpadFocusables()) {
    if (candidate === active) continue;
    const rect = candidate.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = cx - ox;
    const dy = cy - oy;
    let forward = 0;
    let lateral = 0;
    if (direction === 'ArrowRight') { forward = dx; lateral = Math.abs(dy); }
    else if (direction === 'ArrowLeft') { forward = -dx; lateral = Math.abs(dy); }
    else if (direction === 'ArrowDown') { forward = dy; lateral = Math.abs(dx); }
    else if (direction === 'ArrowUp') { forward = -dy; lateral = Math.abs(dx); }
    if (forward < 4) continue;
    const score = forward + lateral * 2.2;
    if (score < bestScore) { bestScore = score; best = candidate; }
  }
  if (!best) return false;
  event.preventDefault();
  best.focus();
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

document.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
    if (moveDpadFocus(event, event.key)) return;
  }
  if (event.key === 'Escape') {
    if ($('.modal-overlay')) return;
    if (state.wizard && !state.wizard.firstRun) closeWizard();
    return;
  }
  if (state.wizard) return;

  const mod = event.metaKey || event.ctrlKey;
  if (mod && ['1', '2', '3', '4', '5', '6'].includes(event.key)) {
    event.preventDefault();
    switchView(['dashboard', 'urls', 'streams', 'clients', 'logs', 'settings'][Number(event.key) - 1]);
  }
  if (mod && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (state.view === 'urls') $('#url-search')?.focus();
    else if (state.view === 'logs') $('#log-search')?.focus();
    else switchView('urls');
  }
});

$$('.rail-btn').forEach((button) => {
  button.addEventListener('click', () => switchView(button.dataset.view));
});

/* ------------------------------------------------------------------------ */
/* Snapshot plumbing                                                        */
/* ------------------------------------------------------------------------ */

function applySnapshot(snapshot) {
  if (!snapshot) return;
  state.snapshot = snapshot;
  if (Array.isArray(snapshot.urls)) state.urls = snapshot.urls;

  if (!state.draftDirty) state.draft = { ...snapshot.settings };
  applyAppearance();

  updateTitlebar();
  scheduleRender();

  if (state.wizard) {
    if (state.wizard.installing) paintWizardProgress();
    if (snapshot.state?.status === 'error' && state.wizard.installing && !state.wizard.error) {
      state.wizard.error = snapshot.state.error || 'The server did not start.';
      state.wizard.installing = false;
      renderWizard();
    }
  }
}

async function startUptimeTicker() {
  if (uptimeTimer) clearInterval(uptimeTimer);
  uptimeTimer = setInterval(() => {
    if (!isRunning()) return;
    updateTitlebar();
    $$('[data-uptime]').forEach((node) => {
      node.textContent = `up ${formatDuration(uptime())}`;
    });
  }, 1000);
}

function bindWindowControls() {
  for (const button of $$('[data-window]')) {
    button.addEventListener('click', () => {
      const action = button.dataset.window;
      if (action === 'minimize') bridge.minimizeWindow?.();
      else if (action === 'maximize') bridge.toggleMaximizeWindow?.();
      else if (action === 'close') bridge.closeWindow?.();
    });
  }
  $('.titlebar')?.addEventListener('dblclick', (event) => {
    if (event.target.closest('button')) return;
    const { classList } = document.body;
    if (!classList.contains('platform-darwin') && !classList.contains('platform-win32')) {
      bridge.toggleMaximizeWindow?.();
    }
  });
}

async function init() {
  bindWindowControls();
  const root = $('#main');
  try {
    const [snapshot, logs] = await Promise.all([bridge.getSnapshot(), bridge.getLogs()]);
    state.snapshot = snapshot;
    state.urls = snapshot.urls || [];
    state.logs = logs || [];
    state.draft = { ...snapshot.settings };

    document.body.classList.add(`platform-${snapshot.platform?.os || bridge.platform || 'linux'}`);
    applyAppearance();

    bridge.onEvent((event) => {
      if (event.type === 'state') applySnapshot(event.payload);
      else if (event.type === 'urls') {
        state.urls = event.payload || [];
        scheduleRender();
      } else if (event.type === 'logs') {
        appendLogs(event.payload);
        if (state.view === 'dashboard') scheduleRender();
      } else if (event.type === 'logs-cleared') {
        state.logs = [];
        if (state.view === 'logs') renderLogRows();
        if (state.view === 'dashboard') state.dashboardKey = '';
        scheduleRender();
      } else if (event.type === 'ready') {
        scheduleRender();
      } else if (event.type === 'extensions') {
        if (state.view === 'extensions' && !state.extensionsLoading && !state.extensionBusy) {
          loadExtensions();
        }
      }
    });

    render(true);
    startUptimeTicker();

    if (snapshot.settings.setupCompleted && !snapshot.latest) {
      bridge.checkServerUpdate().then(applySnapshot).catch(() => {});
    }

    const params = new URLSearchParams(location.search);
    if (!snapshot.settings.setupCompleted) {
      openWizard({ firstRun: true });
    } else if (params.get('setup') === '1' || location.hash === '#setup') {
      openWizard({ firstRun: params.get('first') === '1' });
    }
  } catch (error) {
    root.innerHTML = `
      <div class="empty-state" style="margin-top:12vh">
        <div class="empty-icon">${svg('alert')}</div>
        <h3>The launcher could not start</h3>
        <p>${esc(errorMessage(error, String(error)))}</p>
        <button class="btn btn-primary" onclick="location.reload()">Try again</button>
      </div>`;
  }
}

init();
