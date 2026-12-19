import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  powerSaveBlocker,
  shell,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { ConfigStore, securityNeedsProxy } from './lib/config-store.js';
import { ServerManager } from './lib/server-manager.js';
import { resolvePaths } from './lib/paths.js';
import { goarch, goos } from '../shared/github-release.js';
import { apiDownload, apiRequest, uploadMediaFile } from './lib/server-api.js';
import { AtlasMdns } from './lib/mdns.js';
import { exportCertificate, generateCertificate, importCertificate, readCertificate } from './lib/certificates.js';
import { parseAllowlist } from './lib/security-proxy.js';
import { ExtensionManager } from './lib/extensions.js';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const isDev = process.argv.includes('--dev');
const iconPath = path.join(rootDir, 'build', 'icon.png');

app.setAppUserModelId('dev.atlas.launcher');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  bootstrap();
}

let mainWindow = null;
let tray = null;
let store = null;
let server = null;
let paths = null;
let quitting = false;
let allowQuit = false;
let pendingRestart = false;
let autoOpenedUi = false;
let logBatch = [];
let logBatchTimer = null;
let mdns = null;
let powerBlockerId = null;
let lastServerStatus = 'idle';
let networkSignature = '';
let recoveryTimer = null;
let recoveryAttempts = 0;
let recoveryResetTimer = null;
let lastBattery = null;
let extensionManager = null;

function readBattery() {
  if (process.platform !== 'linux') return null;
  try {
    const base = '/sys/class/power_supply';
    const batteries = fs.readdirSync(base).filter((entry) => entry.startsWith('BAT'));
    if (!batteries.length) return null;
    let capacity = 0;
    let count = 0;
    let charging = false;
    for (const entry of batteries) {
      try {
        const percent = Number.parseInt(fs.readFileSync(path.join(base, entry, 'capacity'), 'utf8').trim(), 10);
        const status = fs.readFileSync(path.join(base, entry, 'status'), 'utf8').trim().toLowerCase();
        if (Number.isFinite(percent)) { capacity += percent; count += 1; }
        if (status === 'charging' || status === 'full') charging = true;
      } catch {}
    }
    if (!count) return null;
    return { percent: Math.round(capacity / count), charging, present: true };
  } catch {
    return null;
  }
}

function batteryGuardActive(settings) {
  const battery = readBattery();
  lastBattery = battery;
  if (!settings.batteryGuard || !battery || battery.charging) return false;
  return battery.percent <= 15;
}

function cancelRecovery() {
  if (recoveryTimer) clearTimeout(recoveryTimer);
  recoveryTimer = null;
  if (recoveryResetTimer) clearTimeout(recoveryResetTimer);
  recoveryResetTimer = null;
}

function scheduleRecovery() {
  const settings = store.get();
  if (!settings.autoRestartServer || quitting || recoveryTimer) return;
  if (server.state.status !== 'crashed') return;
  if (recoveryAttempts >= 3) {
    recoveryAttempts = 0;
    return;
  }
  recoveryAttempts += 1;
  const delay = Math.min(30_000, 3_000 * 2 ** (recoveryAttempts - 1));
  recoveryTimer = setTimeout(() => {
    recoveryTimer = null;
    if (server.state.status !== 'crashed' || quitting) return;
    server.start().catch(() => {});
  }, delay);
}

function fullSnapshot() {
  if (!server || !store) return null;
  const settings = store.get();
  lastBattery = readBattery();
  return {
    ...server.snapshot(),
    settings,
    pendingRestart,
    platform: {
      os: process.platform,
      arch: process.arch,
      goos: goos(process.platform),
      goarch: goarch(process.arch),
      assetName: `atlas-server-${goos(process.platform)}-${goarch(process.arch)}${
        process.platform === 'win32' ? '.exe' : ''
      }`,
      defaultDataDir: paths.defaultDataDir,
      userData: paths.userData,
      binDir: paths.binDir,
      logsDir: paths.logsDir,
    },
    versions: {
      app: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
    },
    isPackaged: app.isPackaged,
    network: describeNetwork(),
    mdns: mdnsState(),
    security: {
      proxy: server.proxy.status(),
      certificate: readCertificate(certificateDir()),
    },
    battery: lastBattery,
    stats: {
      totalStarts: settings.totalStarts,
      crashRecoveryCount: settings.crashRecoveryCount,
      lastStartAt: settings.lastStartAt,
      lastCrashAt: settings.lastCrashAt,
    },
  };
}

function certificateDir() {
  return path.join(paths.userData, 'certificates');
}

function describeNetwork() {
  const entries = [];
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.internal) continue;
      if (address.family !== 'IPv4' && address.family !== 'IPv6') continue;
      const ip = address.address;
      let kind = 'other';
      const lower = name.toLowerCase();
      const octets = ip.split('.').map((part) => Number(part));
      const isTailscale = octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127;
      if (isTailscale || lower.includes('tailscale')) {
        kind = 'tailscale';
      } else if (lower.startsWith('tun') || lower.startsWith('utun') || lower.startsWith('wg') || lower.includes('vpn')) {
        kind = 'vpn';
      } else if (lower.startsWith('wl') || lower.includes('wifi') || lower.includes('wlan')) {
        kind = 'wifi';
      } else if (lower.startsWith('eth') || lower.startsWith('en') || lower.startsWith('usb')) {
        kind = 'ethernet';
      }
      entries.push({ name, address: ip, family: address.family, kind });
    }
  }
  entries.push({ name: 'lo', address: '127.0.0.1', family: 'IPv4', kind: 'localhost' });
  return entries;
}

function networkStamp() {
  return describeNetwork()
    .map((entry) => `${entry.name}:${entry.address}`)
    .sort()
    .join('|');
}

function mdnsState() {
  return mdns?.status || { active: false };
}

function syncMdns() {
  if (!server || !store) return;
  const settings = store.get();
  const shouldAdvertise = settings.mdnsEnabled && settings.host === '0.0.0.0' && server.state.status === 'running';
  if (!shouldAdvertise) {
    mdns?.stop();
    return;
  }
  const state = mdns.start({
    name: settings.mdnsName,
    port: settings.port,
    tls: settings.tlsEnabled,
  });
  mdns.status = state;
}

function syncPowerBlocker() {
  const settings = store?.get();
  const active = Boolean(settings?.keepAwake && server?.isActive() && !batteryGuardActive(settings));
  if (active && powerBlockerId === null) {
    try {
      powerBlockerId = powerSaveBlocker.start('prevent-display-sleep');
    } catch {
      powerBlockerId = null;
    }
  } else if (!active && powerBlockerId !== null) {
    try { powerSaveBlocker.stop(powerBlockerId); } catch {}
    powerBlockerId = null;
  }
}

function recordServerStatus(status, previous) {
  if (!store) return;
  if (status === 'starting' && previous !== 'starting') {
    const current = store.get();
    store.patch({
      totalStarts: current.totalStarts + 1,
      lastStartAt: Date.now(),
    });
  }
  if (status === 'crashed' && previous !== 'crashed') {
    const current = store.get();
    store.patch({
      crashRecoveryCount: current.crashRecoveryCount + 1,
      lastCrashAt: Date.now(),
    });
  }
}

function broadcast(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

function sendSnapshot() {
  broadcast('atlas:event', { type: 'state', payload: fullSnapshot() });
}

function flushLogs() {
  if (logBatchTimer) {
    clearTimeout(logBatchTimer);
    logBatchTimer = null;
  }
  if (!logBatch.length) return;
  broadcast('atlas:event', { type: 'logs', payload: logBatch });
  logBatch = [];
}

function queueLog(line) {
  logBatch.push(line);
  if (!logBatchTimer) logBatchTimer = setTimeout(flushLogs, 80);
}

function applyAutoLaunch(enabled) {
  if (!app.isPackaged || process.platform === 'linux') return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      openAsHidden: false,
      args: [],
    });
  } catch {
    // Not fatal; the setting simply will not apply.
  }
}

function openExternalSafe(url) {
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    shell.openExternal(parsed.toString());
    return true;
  } catch {
    return false;
  }
}

function createWindow() {
  const bounds = store.get().windowBounds || { width: 1280, height: 840 };

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    ...(Number.isFinite(bounds.x) && Number.isFinite(bounds.y) ? { x: bounds.x, y: bounds.y } : {}),
    minWidth: 1000,
    minHeight: 680,
    show: false,
    title: 'Atlas Launcher',
    backgroundColor: '#0a101d',
    icon: iconPath,
    autoHideMenuBar: true,
    ...(process.platform === 'darwin'
      ? {
          titleBarStyle: 'hidden',
          trafficLightPosition: { x: 18, y: 20 },
        }
      : process.platform === 'win32'
        ? {
            titleBarStyle: 'hidden',
            titleBarOverlay: {
              color: '#0a101d',
              symbolColor: '#9fb0c4',
              height: 64,
            },
          }
        : { frame: false }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.loadFile(path.join(rootDir, 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });

  mainWindow.on('close', (event) => {
    if (!allowQuit && store.get().closeToTray) {
      event.preventDefault();
      mainWindow.hide();
      return;
    }
    persistWindowBounds();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function persistWindowBounds() {
  if (!mainWindow || mainWindow.isDestroyed() || !store) return;
  const bounds = mainWindow.getNormalBounds();
  store.patch({ windowBounds: bounds });
}

function showWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function trayMenu() {
  const running = server && ['running', 'starting', 'preparing'].includes(server.state.status);
  return Menu.buildFromTemplate([
    { label: 'Atlas Launcher', enabled: false },
    { type: 'separator' },
    { label: 'Open Atlas Launcher', click: showWindow },
    {
      label: 'Open Web UI',
      enabled: Boolean(running),
      click: () => openExternalSafe(server.localUrl()),
    },
    { type: 'separator' },
    running
      ? { label: 'Stop server', click: () => server.stop().catch(() => {}) }
      : {
          label: 'Start server',
          click: () => {
            server.start().catch(() => {});
            showWindow();
          },
        },
    { type: 'separator' },
    {
      label: 'Quit Atlas',
      click: () => {
        quitSafely();
      },
    },
  ]);
}

function updateTray() {
  if (!tray) return;
  tray.setContextMenu(trayMenu());
  const status = server?.state.status || 'idle';
  tray.setToolTip(`Atlas Launcher · ${status === 'running' ? 'server online' : status}`);
}

function createTray() {
  try {
    const image = nativeImage.createFromPath(iconPath);
    tray = new Tray(image.resize({ width: process.platform === 'darwin' ? 18 : 20 }));
    tray.setToolTip('Atlas Launcher');
    tray.on('click', showWindow);
    updateTray();
  } catch {
    tray = null;
  }
}

function buildMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Atlas Launcher',
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { label: 'Run setup again', click: () => broadcast('atlas:event', { type: 'open-setup' }) },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { label: 'Quit Atlas', accelerator: 'Cmd+Q', click: () => quitSafely() },
        ],
      },
      { role: 'editMenu' },
      { role: 'windowMenu' },
    ]),
  );
}

async function quitSafely() {
  if (quitting) return;
  quitting = true;
  try {
    cancelRecovery();
    mdns?.stop();
    if (powerBlockerId !== null) {
      try { powerSaveBlocker.stop(powerBlockerId); } catch {}
      powerBlockerId = null;
    }
    if (extensionManager) await extensionManager.shutdown();
    if (server) await server.shutdown();
  } catch {
    // Quit regardless.
  }
  allowQuit = true;
  app.quit();
}

function runtimeFieldsChanged(next, previous) {
  return [
    'dataDir', 'host', 'port', 'multiUser', 'publicUrl', 'extraArgs',
    'authEnabled', 'authUsername', 'authPassword', 'authRateLimit', 'allowlist',
    'adminTokenEnabled', 'adminToken', 'tlsEnabled', 'mdnsEnabled', 'mdnsName',
  ].some((field) => String(next[field] ?? '') !== String(previous[field] ?? ''));
}

function wireServerEvents() {
  server.on('state', (snapshot) => {
    const status = snapshot?.state?.status || server.state.status;
    recordServerStatus(status, lastServerStatus);
    lastServerStatus = status;
    if (status === 'running') {
      syncMdns();
      if (recoveryTimer) {
        clearTimeout(recoveryTimer);
        recoveryTimer = null;
      }
      if (recoveryResetTimer) clearTimeout(recoveryResetTimer);
      recoveryResetTimer = setTimeout(() => {
        recoveryResetTimer = null;
        if (server.state.status === 'running') recoveryAttempts = 0;
      }, 60_000);
    }
    if (['idle', 'crashed', 'error', 'stopping'].includes(status)) {
      mdns?.stop();
      if (status !== 'crashed') cancelRecovery();
    }
    if (status === 'crashed') scheduleRecovery();
    syncPowerBlocker();
    sendSnapshot();
    updateTray();
  });
  server.on('urls', (urls) => broadcast('atlas:event', { type: 'urls', payload: urls }));
  server.on('log', (line) => queueLog(line));
  server.on('logs-cleared', () => broadcast('atlas:event', { type: 'logs-cleared' }));
  server.on('ready', (snapshot) => {
    flushLogs();
    sendSnapshot();
    updateTray();
    const settings = store.get();
    if (settings.openUiOnReady && !autoOpenedUi) {
      autoOpenedUi = true;
      openExternalSafe(server.localUrl());
    }
    broadcast('atlas:event', { type: 'ready', payload: snapshot });
  });
  server.on('exit', () => {
    mdns?.stop();
    syncPowerBlocker();
    flushLogs();
    sendSnapshot();
    updateTray();
  });
}

function validateSetupPayload(payload) {
  const dataDir = String(payload?.dataDir || '').trim();
  if (!dataDir) throw new Error('Choose a folder where Atlas can keep its data.');
  try {
    new URL(String(payload?.publicUrl || 'http://example.com'));
  } catch {
    throw new Error('The public URL is not valid.');
  }
  return payload;
}

async function extensionResult(run) {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    return {
      ok: false,
      error: {
        code: error?.code || 'EXTENSION_ERROR',
        message: error?.message || 'The extension operation failed.',
        details: error?.details || {},
      },
    };
  }
}

function registerIpc() {
  ipcMain.handle('app:snapshot', () => fullSnapshot());

  ipcMain.handle('setup:complete', async (_event, payload) => {
    validateSetupPayload(payload);
    const current = store.get();
    store.replace({ ...current, ...payload, setupCompleted: true, windowBounds: current.windowBounds });
    applyAutoLaunch(store.get().autoLaunch);
    fs.mkdirSync(store.get().dataDir, { recursive: true });
    pendingRestart = false;
    sendSnapshot();
    if (payload.startNow !== false) {
      await server.start({ force: false });
    }
    return fullSnapshot();
  });

  ipcMain.handle('settings:save', async (_event, payload) => {
    const patch = payload?.patch || {};
    if (patch.dataDir !== undefined && !String(patch.dataDir).trim()) {
      throw new Error('The data folder cannot be empty.');
    }
    const candidate = { ...store.get(), ...patch };
    if (candidate.authEnabled) {
      if (!/^[A-Za-z0-9._-]{1,64}$/.test(String(candidate.authUsername || ''))) {
        throw new Error('The LAN username must be 1–64 letters, digits, dots, underscores or dashes.');
      }
      if (String(candidate.authPassword || '').length < 8 || String(candidate.authPassword || '').length > 128) {
        throw new Error('The LAN password must be 8–128 characters.');
      }
    }
    if (candidate.adminTokenEnabled) {
      const token = String(candidate.adminToken || '').trim();
      if (token.length < 12 || token.length > 128 || /\s/.test(token)) {
        throw new Error('The admin token must be 12–128 characters with no spaces.');
      }
    }
    if (String(candidate.allowlist || '').trim()) {
      try { parseAllowlist(candidate.allowlist); }
      catch (error) { throw new Error(error.message); }
    }
    if (candidate.tlsEnabled && !readCertificate(certificateDir()).exists) {
      try {
        await generateCertificate(certificateDir());
      } catch (error) {
        throw new Error(`Could not create the TLS certificate: ${error.message}`);
      }
    }
    const before = store.get();
    const next = store.patch(patch);
    const changedRuntime = runtimeFieldsChanged(next, before);
    if (next.dataDir) fs.mkdirSync(next.dataDir, { recursive: true });
    if (before.autoLaunch !== next.autoLaunch) applyAutoLaunch(next.autoLaunch);
    if (before.mdnsEnabled !== next.mdnsEnabled || before.mdnsName !== next.mdnsName || before.tlsEnabled !== next.tlsEnabled) {
      syncMdns();
    }
    syncPowerBlocker();

    if (changedRuntime && server.isActive()) {
      pendingRestart = true;
      server.setState({
        detail: 'Settings saved — restart the server to apply them',
      });
    }
    sendSnapshot();

    // Mirror appearance and radio preferences to the embedded web UI when the
    // server is already running. Both calls are best effort: a stopped server
    // simply keeps the preference in the launcher and applies it on next save.
    if (server.apiAvailable() && !changedRuntime) {
      apiRequest(server, '/ui-prefs', {
        method: 'PUT',
        body: { theme: next.themeMode, palette: next.accent, lang: next.language },
      }).catch(() => {});
      if (before.radioCountry !== next.radioCountry) {
        apiRequest(server, '/radio/country', {
          method: 'PUT',
          body: { country: next.radioCountry },
        }).catch(() => {});
      }
    }

    if (changedRuntime && payload?.restart) {
      pendingRestart = false;
      await server.restart();
    }
    return fullSnapshot();
  });

  ipcMain.handle('server:start', async () => {
    pendingRestart = false;
    cancelRecovery();
    recoveryAttempts = 0;
    await server.start();
    return fullSnapshot();
  });
  ipcMain.handle('server:stop', async () => {
    cancelRecovery();
    recoveryAttempts = 0;
    await server.stop();
    return fullSnapshot();
  });
  ipcMain.handle('server:restart', async () => {
    pendingRestart = false;
    await server.restart();
    return fullSnapshot();
  });
  ipcMain.handle('server:checkUpdate', async () => {
    await server.checkServerUpdate();
    return fullSnapshot();
  });
  ipcMain.handle('server:installUpdate', async () => {
    const wasActive = server.isActive();
    if (wasActive) await server.stop();
    await server.ensureBinary({ force: true });
    if (wasActive) await server.start();
    else sendSnapshot();
    return fullSnapshot();
  });
  ipcMain.handle('server:checkLauncherUpdate', async () => {
    await server.checkLauncherUpdate();
    return fullSnapshot();
  });

  ipcMain.handle('api:request', async (_event, payload) => {
    const rawPath = String(payload?.path || '');
    const allowed = ['/live/', '/media', '/radio', '/clients', '/ui-prefs', '/health', '/backup'];
    if (!allowed.some((prefix) => rawPath === prefix || rawPath.startsWith(prefix))) {
      throw new Error('That Atlas API route is not available from the launcher.');
    }
    const method = String(payload?.method || 'GET').toUpperCase();
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) throw new Error('Unsupported request method.');
    return apiRequest(server, rawPath, { method, body: payload?.body ?? null });
  });

  ipcMain.handle('api:uploadMedia', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Add audio or video to Atlas',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Media', extensions: ['mp3', 'flac', 'm4a', 'aac', 'ogg', 'opus', 'wav', 'mp4', 'm4v', 'mkv', 'webm', 'mov', 'avi', 'ts'] }],
    });
    if (result.canceled || !result.filePaths.length) return { uploaded: 0 };
    const items = [];
    for (const file of result.filePaths) {
      const response = await uploadMediaFile(server, file);
      if (response?.item) items.push(response.item);
    }
    return { uploaded: items.length, items };
  });

  ipcMain.handle('api:importMediaDir', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Link a folder of music or video into Atlas',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return { imported: 0 };
    const sourceRoot = result.filePaths[0];
    const mediaExtensions = new Set(['.mp3', '.flac', '.m4a', '.aac', '.ogg', '.opus', '.wav', '.mp4', '.m4v', '.mkv', '.webm', '.mov', '.avi', '.ts']);
    const targetRoot = path.join(store.get().dataDir, 'media', 'Imported', path.basename(sourceRoot));
    fs.mkdirSync(targetRoot, { recursive: true });
    let imported = 0;
    let skipped = 0;
    const walk = (dir) => {
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const source = path.join(dir, entry.name);
        if (entry.isDirectory()) { walk(source); continue; }
        if (!entry.isFile()) continue;
        if (!mediaExtensions.has(path.extname(entry.name).toLowerCase())) continue;
        if (imported + skipped >= 5000) return;
        const relative = path.relative(sourceRoot, source);
        const target = path.join(targetRoot, relative);
        try {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          if (fs.existsSync(target)) { skipped += 1; continue; }
          fs.linkSync(source, target);
          imported += 1;
        } catch {
          skipped += 1;
        }
      }
    };
    walk(sourceRoot);
    return { imported, skipped, folder: targetRoot };
  });

  ipcMain.handle('api:importPlaylist', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import an M3U playlist',
      properties: ['openFile'],
      filters: [{ name: 'M3U playlist', extensions: ['m3u', 'm3u8'] }],
    });
    if (result.canceled || !result.filePaths[0]) return { imported: false };
    const file = result.filePaths[0];
    const stats = fs.statSync(file);
    if (stats.size > 6 * 1024 * 1024) throw new Error('Playlist files must be 6 MB or smaller.');
    const content = fs.readFileSync(file, 'utf8');
    const name = path.basename(file).replace(/\.(m3u8?|M3U8?)$/i, '');
    const response = await apiRequest(server, '/live/extra-sources/upload', {
      method: 'POST',
      body: { name, content },
    });
    return { imported: true, response };
  });

  ipcMain.handle('api:backupExport', async (_event, options = {}) => {
    const buffer = await apiDownload(server, '/backup?download=1');
    let bundle;
    try { bundle = JSON.parse(buffer.toString('utf8')); }
    catch { throw new Error('Atlas returned an invalid backup file.'); }
    const settings = store.get();
    bundle.launcher_settings = {
      dataDir: settings.dataDir,
      host: settings.host,
      port: settings.port,
      multiUser: settings.multiUser,
      publicUrl: settings.publicUrl,
      radioCountry: settings.radioCountry,
      themeMode: settings.themeMode,
      accent: settings.accent,
      language: settings.language,
      ...(options.includeCredentials
        ? {
            authEnabled: settings.authEnabled,
            authUsername: settings.authUsername,
            authPassword: settings.authPassword,
            allowlist: settings.allowlist,
            adminTokenEnabled: settings.adminTokenEnabled,
            adminToken: settings.adminToken,
            tlsEnabled: settings.tlsEnabled,
          }
        : {}),
    };
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Atlas backup',
      defaultPath: path.join(app.getPath('documents'), `atlas-backup-${new Date().toISOString().slice(0, 10)}.json`),
      filters: [{ name: 'JSON backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    fs.writeFileSync(result.filePath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
    return { saved: true, path: result.filePath };
  });

  ipcMain.handle('api:backupRestore', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Restore an Atlas backup',
      properties: ['openFile'],
      filters: [{ name: 'JSON backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths[0]) return { restored: false };
    const raw = fs.readFileSync(result.filePaths[0], 'utf8');
    let bundle;
    try { bundle = JSON.parse(raw); }
    catch { throw new Error('That file is not valid JSON.'); }
    if (!bundle || typeof bundle !== 'object') throw new Error('That file is not an Atlas backup.');
    const launcherSettings = bundle.launcher_settings && typeof bundle.launcher_settings === 'object'
      ? bundle.launcher_settings
      : null;
    delete bundle.launcher_settings;
    const response = await apiRequest(server, '/backup/restore', {
      method: 'POST',
      body: bundle,
      timeout: 60_000,
    });
    if (launcherSettings) {
      const allowed = ['dataDir', 'host', 'port', 'multiUser', 'publicUrl', 'radioCountry', 'themeMode', 'accent', 'language', 'authEnabled', 'authUsername', 'authPassword', 'allowlist', 'adminTokenEnabled', 'adminToken', 'tlsEnabled'];
      const patch = {};
      for (const key of allowed) {
        if (launcherSettings[key] !== undefined) patch[key] = launcherSettings[key];
      }
      const before = store.get();
      const next = store.patch(patch);
      if (next.tlsEnabled && !readCertificate(certificateDir()).exists) {
        await generateCertificate(certificateDir()).catch(() => {});
      }
      if (before.autoLaunch !== next.autoLaunch) applyAutoLaunch(next.autoLaunch);
      syncMdns();
      syncPowerBlocker();
      if (runtimeFieldsChanged(next, before) && server.isActive()) pendingRestart = true;
      sendSnapshot();
    }
    return { restored: true, response };
  });

  ipcMain.handle('qr:generate', async (_event, text) => {
    const value = String(text || '').slice(0, 2048);
    if (!value) throw new Error('Nothing to encode.');
    return QRCode.toDataURL(value, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 420,
      color: { dark: '#0a101d', light: '#f8fafc' },
    });
  });

  ipcMain.handle('security:certInfo', () => readCertificate(certificateDir()));
  ipcMain.handle('security:regenerateCert', async () => {
    const info = await generateCertificate(certificateDir(), { force: true });
    sendSnapshot();
    return info;
  });
  ipcMain.handle('security:exportCert', async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export the Atlas TLS certificate',
      defaultPath: path.join(app.getPath('documents'), 'atlas-server.crt'),
      filters: [{ name: 'Certificate', extensions: ['crt', 'pem'] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    exportCertificate(certificateDir(), result.filePath);
    return { saved: true, path: result.filePath };
  });
  ipcMain.handle('security:importCert', async () => {
    const cert = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose the certificate (.crt / .pem)',
      properties: ['openFile'],
      filters: [{ name: 'Certificate', extensions: ['crt', 'pem', 'cer'] }],
    });
    if (cert.canceled || !cert.filePaths[0]) return { imported: false };
    const key = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose the matching private key (.key / .pem)',
      properties: ['openFile'],
      filters: [{ name: 'Private key', extensions: ['key', 'pem'] }],
    });
    if (key.canceled || !key.filePaths[0]) return { imported: false };
    const info = importCertificate(certificateDir(), cert.filePaths[0], key.filePaths[0]);
    sendSnapshot();
    return { imported: true, info };
  });
  ipcMain.handle('stats:reset', () => {
    store.patch({ totalStarts: 0, crashRecoveryCount: 0, lastStartAt: null, lastCrashAt: null });
    sendSnapshot();
    return fullSnapshot();
  });

  ipcMain.handle('logs:get', () => server.getLogs());
  ipcMain.handle('logs:clear', () => {
    server.clearLogs();
    return true;
  });
  ipcMain.handle('logs:export', async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Atlas server log',
      defaultPath: path.join(app.getPath('documents'), `atlas-server-${Date.now()}.log`),
      filters: [{ name: 'Log file', extensions: ['log', 'txt'] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    const text = server
      .getLogs()
      .map((line) => line.raw)
      .join('\n');
    fs.writeFileSync(result.filePath, `${text}\n`, 'utf8');
    return { saved: true, path: result.filePath };
  });
  ipcMain.handle('logs:reveal', () => {
    if (fs.existsSync(paths.serverLogFile)) {
      shell.showItemInFolder(paths.serverLogFile);
    } else {
      shell.openPath(paths.userData);
    }
    return true;
  });

  ipcMain.handle('dialog:pickDirectory', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose the Atlas data folder',
      defaultPath: store.get().dataDir || paths.defaultDataDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('dialog:openDataDir', async () => {
    const dir = store.get().dataDir;
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return true;
  });

  ipcMain.handle('clipboard:write', (_event, text) => {
    const value = String(text ?? '');
    if (value.length > 1_000_000) return false;
    clipboard.writeText(value);
    return true;
  });

  ipcMain.handle('extensions:status', () => extensionResult(() => extensionManager.status()));
  ipcMain.handle('extensions:setup', (_event, options = {}) => extensionResult(() => extensionManager.setup({ force: Boolean(options?.force) })));
  ipcMain.handle('extensions:install', (_event, payload = {}) => extensionResult(() => extensionManager.install(payload?.id, {
    confirmation: String(payload?.confirmation || ''),
    update: payload?.update === undefined ? null : Boolean(payload.update),
  })));
  ipcMain.handle('extensions:start', (_event, payload = {}) => extensionResult(() => extensionManager.start(payload?.id, {
    confirmation: String(payload?.confirmation || ''),
  })));
  ipcMain.handle('extensions:stop', (_event, payload = {}) => extensionResult(() => extensionManager.stop(payload?.id)));
  ipcMain.handle('extensions:uninstall', (_event, payload = {}) => extensionResult(() => extensionManager.uninstall(payload?.id)));
  ipcMain.handle('extensions:logs', (_event, payload = {}) => extensionResult(() => extensionManager.logs(payload?.id)));
  ipcMain.handle('extensions:health', (_event, payload = {}) => extensionResult(() => extensionManager.refreshHealth(payload?.id)));

  ipcMain.handle('shell:openExternal', (_event, url) => openExternalSafe(url));
  ipcMain.handle('app:quit', () => quitSafely());
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
    return true;
  });
  ipcMain.handle('window:toggleMaximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', () => {
    mainWindow?.close();
    return true;
  });

  ipcMain.handle('port:check', async (_event, port) => {
    const value = Number.parseInt(port, 10);
    if (!Number.isInteger(value) || value < 1 || value > 65535) {
      return { available: false, error: 'Enter a port between 1 and 65535.' };
    }
    return new Promise((resolve) => {
      const probe = net.createServer();
      probe.once('error', (error) => {
        resolve({
          available: false,
          error:
            error.code === 'EADDRINUSE'
              ? `Port ${value} is already in use by another app.`
              : error.message,
        });
      });
      probe.once('listening', () => {
        probe.close(() => resolve({ available: true }));
      });
      probe.listen({ port: value, host: '0.0.0.0', exclusive: true });
    });
  });
}

async function bootstrap() {
  await app.whenReady();
  paths = resolvePaths({ userData: app.getPath('userData'), home: app.getPath('home') });
  store = new ConfigStore(paths.configFile, { defaultDataDir: paths.defaultDataDir });
  store.load();
  applyAutoLaunch(store.get().autoLaunch);
  mdns = new AtlasMdns();
  mdns.status = { active: false };
  networkSignature = networkStamp();
  setInterval(() => {
    const next = networkStamp();
    if (next !== networkSignature) {
      networkSignature = next;
      broadcast('atlas:event', { type: 'network', payload: describeNetwork() });
      sendSnapshot();
    }
  }, 15_000).unref?.();

  extensionManager = new ExtensionManager({
    userData: paths.userData,
    onChange: () => broadcast('atlas:event', { type: 'extensions' }),
  });
  server = new ServerManager({
    paths,
    configStore: store,
    appVersion: app.getVersion(),
  });
  wireServerEvents();
  registerIpc();
  buildMenu();
  createWindow();
  createTray();

  const settings = store.get();
  if (settings.setupCompleted) {
    server.checkLauncherUpdate().catch(() => {});
    if (settings.startServerOnLaunch) {
      server.start().catch(() => {});
    }
  }

  app.on('second-instance', showWindow);
  app.on('activate', showWindow);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !store?.get().closeToTray) {
    app.quit();
  }
});

app.on('before-quit', (event) => {
  if (allowQuit) return;
  event.preventDefault();
  quitSafely();
});
