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
  key: '<circle cx="8" cy="8" r="4"/><path d="m11 11 8 8M16.5 16.5l2-2M14.5 14.5l2-2"/>',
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
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

/* ------------------------------------------------------------------------ */
/* State                                                                    */
/* ------------------------------------------------------------------------ */

const state = {
  snapshot: null,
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
  autoScroll: true,
  draft: null,
  draftDirty: false,
  saving: false,
  wizard: null,
  busy: false,
  portCheckTimer: null,
  wizardPortTimer: null,
  lastRenderedLogs: [],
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
  node.innerHTML = `${svg(tone === 'error' ? 'alert' : tone === 'warn' ? 'alert' : 'check')}<div>${esc(message)}</div>`;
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
  if (isRunning()) text = `Server online · up ${formatDuration(uptime())}`;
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
      ? 'Your library is live.'
      : s.status === 'crashed'
        ? 'The server stopped on its own.'
        : s.status === 'error'
          ? 'Atlas needs a hand.'
          : s.status === 'starting' || s.status === 'preparing'
            ? 'Bringing Atlas online…'
            : s.status === 'stopping'
              ? 'Shutting down safely…'
              : 'Server is parked.';

  const endpointCount = urls.length
    ? `${urls.length} endpoint${urls.length === 1 ? '' : 's'}`
    : 'all endpoints';
  const copy =
    s.status === 'running'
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
          <strong>Atlas Server ${esc(snap().latest.tag)} is available</strong>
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

  const heroButtons = running
    ? `<button class="btn" data-action="stop"><span>${svg('stop')}</span>Stop</button>
       <button class="btn" data-action="restart"><span>${svg('restart')}</span>Restart</button>
       <button class="btn btn-primary" data-action="open-local"><span>${svg('external')}</span>Open web UI</button>`
    : isBusy()
      ? `<button class="btn" disabled><span class="spinner" style="width:14px;height:14px;border-width:2px"></span>${esc(meta.label)}</button>`
      : `<button class="btn btn-primary" data-action="start"><span>${svg('play')}</span>Start server</button>
         ${
           lanUrl
             ? `<button class="btn" data-action="open-lan"><span>${svg('wifi')}</span>Open LAN UI</button>`
             : ''
         }`;

  const endpointRows = urls.slice(0, 5).map((entry) => endpointRow(entry, true)).join('');

  const activity = state.logs.slice(-8);

  const main = $('#main');
  main.innerHTML = `
    <section class="view" id="dashboard-view">
      ${banners.join('')}
      <div class="view-head">
        <div>
          <p class="eyebrow">Self-hosted media server</p>
          <h1>Atlas Server</h1>
          <p class="sub">The newest release, fetched and verified by the launcher. Every URL the server prints lands here.</p>
        </div>
        <div class="head-actions">
          <button class="btn" data-action="check-update">${svg('refresh')}Check for updates</button>
        </div>
      </div>

      <section class="hero">
        <div class="hero-main">
          <span class="status-pill ${meta.pill}"><span class="dot ${meta.dot}"></span>${esc(meta.label)}</span>
          <h2>${esc(headline)}</h2>
          <p class="hero-copy">${esc(copy)}</p>
          <div class="hero-meta">
            <span class="chip chip-version">${snap().installed?.version ? `v${esc(snap().installed.version)}` : 'no build yet'}</span>
            <span class="chip">Port ${esc(settings().port)}</span>
            <span class="chip">${settings().host === '0.0.0.0' ? 'LAN enabled' : 'This PC only'}</span>
            ${running ? `<span class="chip"><span class="dot is-running" style="width:5px;height:5px"></span><span data-uptime>up ${formatDuration(uptime())}</span></span>` : ''}
            ${health.provider_count ? `<span class="chip">${health.provider_count} providers</span>` : ''}
          </div>
          <div class="hero-actions">${heroButtons}</div>
        </div>
        <div class="hero-visual">
          <div class="orbit" data-state="${esc(s.status)}" aria-hidden="true">
            <div class="orbit-core">${svg('server')}</div>
            <span class="orbit-dot"></span>
            <span class="orbit-dot alt"></span>
            <span class="orbit-label">${running ? 'streaming' : online ? 'booting' : 'standby'}</span>
          </div>
        </div>
      </section>

      <div class="stat-grid">
        <button class="stat stat-link" data-action="open-local" ${running ? '' : 'disabled style="opacity:.7;cursor:default"'}>
          <div class="stat-head"><span class="stat-label">Web UI</span><span class="stat-icon">${svg('globe')}</span></div>
          <div class="stat-value text" title="${esc(localUrl)}">${esc(localUrl)}</div>
          <div class="stat-sub">${running ? 'Open the library in your browser' : 'Available when the server is online'}</div>
        </button>
        <div class="stat">
          <div class="stat-head"><span class="stat-label">Endpoints</span><span class="stat-icon">${svg('link')}</span></div>
          <div class="stat-value">${urls.length || '—'}</div>
          <div class="stat-sub">${urls.length ? `${localCount} local · ${lanCount} on your network` : 'Printed in the startup banner'}</div>
        </div>
        <div class="stat">
          <div class="stat-head"><span class="stat-label">Library</span><span class="stat-icon">${svg('film')}</span></div>
          <div class="stat-value">${health.library_count ?? '—'}</div>
          <div class="stat-sub">${health.provider_count ? `Across ${health.provider_count} providers` : 'Waiting for the server'}</div>
        </div>
        <div class="stat">
          <div class="stat-head"><span class="stat-label">Live TV</span><span class="stat-icon">${svg('tv')}</span></div>
          <div class="stat-value">${health.live_channels_count ?? '—'}</div>
          <div class="stat-sub">${health.radio_stations_count ? `${health.radio_stations_count} radio stations` : 'Channels and EPG guide'}</div>
        </div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">${svg('link')}Endpoints</h2>
              <p class="panel-sub">Harvested live from the server log and /health</p>
            </div>
            <button class="panel-link" data-action="view-urls">All ${urls.length || ''} ${svg('chevronRight')}</button>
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
        <div class="endpoint-name">${esc(entry.label)} <span class="badge badge-${esc(entry.scope)}">${esc(entry.scopeLabel)}</span></div>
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

function mountUrls(force = false) {
  if (force || state.mountedView !== 'urls') {
    state.mountedView = 'urls';
    state.urlsKey = '';
    state.urlQuery = '';
    state.urlScope = 'all';
    state.urlCategory = 'all';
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
  const scopeKey = `${urls.map((entry) => `${entry.id}:${entry.label}:${entry.category}:${entry.scope}`).join('|')}`;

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
        <article class="url-card" data-scope="${esc(entry.scope)}" data-cat="${esc(entry.category)}" data-search="${esc(blob)}">
          <span class="endpoint-icon" data-cat="${esc(entry.category)}">${svg(icon)}</span>
          <div class="endpoint-body">
            <div class="url-title-row">
              <span class="url-title">${esc(entry.label)}</span>
              <span class="badge badge-${esc(entry.scope)}">${esc(entry.scopeLabel)}</span>
              ${entry.source === 'health' ? '<span class="badge">live</span>' : ''}
            </div>
            <div class="url-desc">${esc(entry.description || '')}</div>
            <div class="url-value">${esc(entry.url)}</div>
          </div>
          <div class="actions">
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
    const show = matchesQuery && matchesScope && matchesCategory;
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
  state.urlScope = 'all';
  state.urlCategory = 'all';
  const search = $('#url-search');
  if (search) search.value = '';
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
            <button class="btn" data-action="export-logs">${svg('download')}Export</button>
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
    $('#log-autoscroll').addEventListener('change', (event) => {
      state.autoScroll = event.target.checked;
      const consoleEl = $('#log-console');
      if (state.autoScroll && consoleEl) consoleEl.scrollTop = consoleEl.scrollHeight;
    });
  }

  renderLogRows();
}

function filteredLogs() {
  const query = state.logQuery.trim().toLowerCase();
  return state.logs.filter((entry) => {
    if (state.logLevel === 'warn' && entry.level !== 'warn') return false;
    if (state.logLevel === 'error' && entry.level !== 'error') return false;
    if (state.logLevel === 'info' && !['info', 'muted'].includes(entry.level)) return false;
    if (!query) return true;
    return (entry.text || '').toLowerCase().includes(query);
  });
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
    toast(error.message || 'Could not clear the log buffer.', 'error');
    return;
  }
}

async function exportLogs() {
  try {
    const result = await bridge.exportLogs();
    if (result?.saved) toast(result.path ? `Log saved to ${result.path}` : 'Log exported');
  } catch (error) {
    toast(error.message || 'Could not export the log.', 'error');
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
    const needsRestart = ['host', 'port', 'dataDir', 'publicUrl', 'extraArgs', 'multiUser'].some((key) =>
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
    markDirty();
    updateSettingsDynamic();
    updateTitlebar();
    state.dashboardKey = '';
    toast(result.pendingRestart ? 'Saved — restart the server to apply' : 'Settings saved');
  } catch (error) {
    toast(error.message || 'Could not save settings.', 'error');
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
    toast(error.message || 'Could not open the folder picker.', 'error');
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
    toast(error.message || 'The server could not start.', 'error');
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
    toast(error.message || 'The server could not stop.', 'error');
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
    toast(error.message || 'Restart failed.', 'error');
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
    toast(error.message || 'Could not check for updates.', 'error');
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
    toast(error.message || 'Update failed.', 'error');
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
    title: 'A proper home for Atlas',
    blurb: 'One click fetches the newest server build, verifies it and starts it. No terminal, no flags to memorise.',
    perks: ['Newest release, straight from GitHub', 'SHA-256 checksum verified', 'Runs locally on this machine'],
  },
  {
    title: 'Your library stays yours',
    blurb: 'Choose where Atlas keeps its database, library and watch history. Media files stay exactly where they are.',
    perks: ['Survives launcher updates', 'Easy to back up', 'Can live on another drive'],
  },
  {
    title: 'Reach every screen',
    blurb: 'Atlas can serve this computer alone, or every tablet, TV and player on your Wi-Fi.',
    perks: ['Phones and tablets', 'Infuse, VLC, Kodi and Stremio', 'Optional accounts for shared networks'],
  },
  {
    title: 'Set the vibe',
    blurb: 'Decide how the launcher and the server behave when you open Atlas.',
    perks: ['Start the server automatically', 'Open the web UI when ready', 'Keep running in the system tray'],
  },
  {
    title: 'Ready when you are',
    blurb: 'The launcher will download the release, verify it and bring the server online.',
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
            <span class="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none">
                <defs>
                  <linearGradient id="wizard-gradient" x1="5" y1="5" x2="28" y2="28" gradientUnits="userSpaceOnUse">
                    <stop stop-color="#4ef0b5" />
                    <stop offset="1" stop-color="#38bdf8" />
                  </linearGradient>
                </defs>
                <path d="M16 3.6 27.1 9.8v12.4L16 28.4 4.9 22.2V9.8L16 3.6Z" stroke="url(#wizard-gradient)" stroke-width="1.6" />
                <circle cx="16" cy="16" r="6.4" stroke="url(#wizard-gradient)" stroke-width="1.3" />
                <path d="M9.6 16h12.8M16 9.6c3.5 3.7 3.5 9.1 0 12.8M16 9.6c-3.5 3.7-3.5 9.1 0 12.8" stroke="url(#wizard-gradient)" stroke-width="1.05" opacity=".9" />
                <circle cx="26.2" cy="7.4" r="1.9" fill="#35e0a1" />
              </svg>
            </span>
            <span class="brand-name">ATLAS</span>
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
    state.wizard.error = error.message || 'Setup could not finish.';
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
    toast(error.message || 'Could not open the folder picker.', 'error');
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
    toast(error.message || 'Could not save your setup.', 'error');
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

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if ($('.modal-overlay')) return;
    if (state.wizard && !state.wizard.firstRun) closeWizard();
    return;
  }
  if (state.wizard) return;

  const mod = event.metaKey || event.ctrlKey;
  if (mod && ['1', '2', '3', '4'].includes(event.key)) {
    event.preventDefault();
    switchView(['dashboard', 'urls', 'logs', 'settings'][Number(event.key) - 1]);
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
        <p>${esc(error.message || String(error))}</p>
        <button class="btn btn-primary" onclick="location.reload()">Try again</button>
      </div>`;
  }
}

init();
