const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Set();

ipcRenderer.on('atlas:event', (_event, payload) => {
  for (const listener of listeners) {
    try {
      listener(payload);
    } catch {
      // A renderer listener must never break the bridge.
    }
  }
});

contextBridge.exposeInMainWorld('atlas', {
  native: true,
  platform: process.platform,
  arch: process.arch,
  getSnapshot: () => ipcRenderer.invoke('app:snapshot'),
  onEvent: (callback) => {
    listeners.add(callback);
    return () => listeners.delete(callback);
  },
  completeSetup: (payload) => ipcRenderer.invoke('setup:complete', payload),
  saveSettings: (patch, options) => ipcRenderer.invoke('settings:save', { patch, ...options }),
  startServer: () => ipcRenderer.invoke('server:start'),
  stopServer: () => ipcRenderer.invoke('server:stop'),
  restartServer: () => ipcRenderer.invoke('server:restart'),
  checkServerUpdate: () => ipcRenderer.invoke('server:checkUpdate'),
  installServerUpdate: () => ipcRenderer.invoke('server:installUpdate'),
  checkLauncherUpdate: () => ipcRenderer.invoke('server:checkLauncherUpdate'),
  getLogs: () => ipcRenderer.invoke('logs:get'),
  clearLogs: () => ipcRenderer.invoke('logs:clear'),
  exportLogs: () => ipcRenderer.invoke('logs:export'),
  revealLogFile: () => ipcRenderer.invoke('logs:reveal'),
  pickDirectory: () => ipcRenderer.invoke('dialog:pickDirectory'),
  openDataDir: () => ipcRenderer.invoke('dialog:openDataDir'),
  copyText: (text) => ipcRenderer.invoke('clipboard:write', text),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  extensions: {
    status: () => ipcRenderer.invoke('extensions:status'),
    setup: (options) => ipcRenderer.invoke('extensions:setup', options),
    install: (payload) => ipcRenderer.invoke('extensions:install', payload),
    start: (payload) => ipcRenderer.invoke('extensions:start', payload),
    stop: (payload) => ipcRenderer.invoke('extensions:stop', payload),
    uninstall: (payload) => ipcRenderer.invoke('extensions:uninstall', payload),
    logs: (payload) => ipcRenderer.invoke('extensions:logs', payload),
    health: (payload) => ipcRenderer.invoke('extensions:health', payload),
  },
  checkPort: (port) => ipcRenderer.invoke('port:check', port),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggleMaximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  quit: () => ipcRenderer.invoke('app:quit'),
  apiRequest: (path, method = 'GET', body = null) => ipcRenderer.invoke('api:request', { path, method, body }),
  uploadMedia: () => ipcRenderer.invoke('api:uploadMedia'),
  importMediaDir: () => ipcRenderer.invoke('api:importMediaDir'),
  importPlaylist: () => ipcRenderer.invoke('api:importPlaylist'),
  backupExport: (options) => ipcRenderer.invoke('api:backupExport', options),
  backupRestore: () => ipcRenderer.invoke('api:backupRestore'),
  generateQr: (text) => ipcRenderer.invoke('qr:generate', text),
  certInfo: () => ipcRenderer.invoke('security:certInfo'),
  regenerateCert: () => ipcRenderer.invoke('security:regenerateCert'),
  exportCert: () => ipcRenderer.invoke('security:exportCert'),
  importCert: () => ipcRenderer.invoke('security:importCert'),
  resetStats: () => ipcRenderer.invoke('stats:reset'),
});
