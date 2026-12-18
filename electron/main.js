import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  shell,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { ConfigStore } from './lib/config-store.js';
import { ServerManager } from './lib/server-manager.js';
import { resolvePaths } from './lib/paths.js';
import { goarch, goos } from '../shared/github-release.js';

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

function fullSnapshot() {
  if (!server || !store) return null;
  const settings = store.get();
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
  };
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
    backgroundColor: '#070b12',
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
              color: '#070b12',
              symbolColor: '#93a4bd',
              height: 56,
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
    if (server) await server.shutdown();
  } catch {
    // Quit regardless.
  }
  allowQuit = true;
  app.quit();
}

function runtimeFieldsChanged(next, previous) {
  return ['dataDir', 'host', 'port', 'multiUser', 'publicUrl', 'extraArgs'].some(
    (field) => String(next[field] ?? '') !== String(previous[field] ?? ''),
  );
}

function wireServerEvents() {
  server.on('state', () => {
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
    const before = store.get();
    const next = store.patch(patch);
    const changedRuntime = runtimeFieldsChanged(next, before);
    if (next.dataDir) fs.mkdirSync(next.dataDir, { recursive: true });
    if (before.autoLaunch !== next.autoLaunch) applyAutoLaunch(next.autoLaunch);

    if (changedRuntime && server.isActive()) {
      pendingRestart = true;
      server.setState({
        detail: 'Settings saved — restart the server to apply them',
      });
    }
    sendSnapshot();

    if (changedRuntime && payload?.restart) {
      pendingRestart = false;
      await server.restart();
    }
    return fullSnapshot();
  });

  ipcMain.handle('server:start', async () => {
    pendingRestart = false;
    await server.start();
    return fullSnapshot();
  });
  ipcMain.handle('server:stop', async () => {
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
