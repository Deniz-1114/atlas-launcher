import fs from 'node:fs';
import path from 'node:path';

export const SETTINGS_SCHEMA = 2;
export const DEFAULT_PORT = 8085;
export const ALLOWED_HOSTS = ['127.0.0.1', '0.0.0.0'];

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: SETTINGS_SCHEMA,
  setupCompleted: false,
  dataDir: '',
  host: '127.0.0.1',
  port: DEFAULT_PORT,
  multiUser: false,
  publicUrl: '',
  extraArgs: '',
  startServerOnLaunch: true,
  openUiOnReady: false,
  autoUpdateServer: true,
  autoLaunch: false,
  closeToTray: false,
  windowBounds: null,
  authEnabled: false,
  authUsername: 'atlas',
  authPassword: '',
  authRateLimit: true,
  allowlist: '',
  adminTokenEnabled: false,
  adminToken: '',
  tlsEnabled: false,
  mdnsEnabled: false,
  mdnsName: 'Atlas Server',
  themeMode: 'dark',
  accent: 'coral',
  language: 'en',
  keepAwake: false,
  batteryGuard: true,
  autoRestartServer: true,
  radioCountry: 'TR',
  totalStarts: 0,
  crashRecoveryCount: 0,
  lastStartAt: null,
  lastCrashAt: null,
});

function asBoolean(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

function normalizePort(value) {
  const port = Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return DEFAULT_PORT;
  return port;
}

function normalizePublicUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function normalizeText(value, max, fallback = '') {
  return String(value ?? fallback).replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function normalizeSecret(value, max = 128) {
  return String(value ?? '').replace(/[\r\n]/g, '').slice(0, max);
}

function normalizeChoice(value, choices, fallback) {
  return choices.includes(value) ? value : fallback;
}

function normalizeCounter(value) {
  const number = Number.parseInt(value, 10);
  return Number.isInteger(number) && number >= 0 && number < 1_000_000 ? number : 0;
}

function normalizeAllowlist(value) {
  return String(value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 64)
    .join(', ')
    .slice(0, 1000);
}

function normalizeBounds(value) {
  if (!value || typeof value !== 'object') return null;
  const width = Number(value.width);
  const height = Number(value.height);
  const x = Number(value.x);
  const y = Number(value.y);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width < 900 || height < 600) return null;
  return {
    width: Math.round(width),
    height: Math.round(height),
    ...(Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y) } : {}),
  };
}

/** Merge persisted settings over defaults and repair anything invalid. */
export function normalizeSettings(input, { defaultDataDir = '' } = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const host = ALLOWED_HOSTS.includes(source.host) ? source.host : DEFAULT_SETTINGS.host;
  const dataDir = String(source.dataDir ?? '').trim() || defaultDataDir;
  const extraArgs = String(source.extraArgs ?? '')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 1000);

  return {
    schemaVersion: SETTINGS_SCHEMA,
    setupCompleted: asBoolean(source.setupCompleted, DEFAULT_SETTINGS.setupCompleted),
    dataDir,
    host,
    port: normalizePort(source.port),
    multiUser: asBoolean(source.multiUser, DEFAULT_SETTINGS.multiUser),
    publicUrl: normalizePublicUrl(source.publicUrl),
    extraArgs,
    startServerOnLaunch: asBoolean(
      source.startServerOnLaunch,
      DEFAULT_SETTINGS.startServerOnLaunch,
    ),
    openUiOnReady: asBoolean(source.openUiOnReady, DEFAULT_SETTINGS.openUiOnReady),
    autoUpdateServer: asBoolean(source.autoUpdateServer, DEFAULT_SETTINGS.autoUpdateServer),
    autoLaunch: asBoolean(source.autoLaunch, DEFAULT_SETTINGS.autoLaunch),
    closeToTray: asBoolean(source.closeToTray, DEFAULT_SETTINGS.closeToTray),
    windowBounds: normalizeBounds(source.windowBounds),
    authEnabled: asBoolean(source.authEnabled, DEFAULT_SETTINGS.authEnabled),
    authUsername: normalizeText(source.authUsername, 64, DEFAULT_SETTINGS.authUsername) || 'atlas',
    authPassword: normalizeSecret(source.authPassword, 128),
    authRateLimit: asBoolean(source.authRateLimit, DEFAULT_SETTINGS.authRateLimit),
    allowlist: normalizeAllowlist(source.allowlist),
    adminTokenEnabled: asBoolean(source.adminTokenEnabled, DEFAULT_SETTINGS.adminTokenEnabled),
    adminToken: normalizeSecret(source.adminToken, 128),
    tlsEnabled: asBoolean(source.tlsEnabled, DEFAULT_SETTINGS.tlsEnabled),
    mdnsEnabled: asBoolean(source.mdnsEnabled, DEFAULT_SETTINGS.mdnsEnabled),
    mdnsName: normalizeText(source.mdnsName, 63, DEFAULT_SETTINGS.mdnsName) || DEFAULT_SETTINGS.mdnsName,
    themeMode: normalizeChoice(source.themeMode, ['dark', 'light'], DEFAULT_SETTINGS.themeMode),
    accent: normalizeChoice(source.accent, ['coral', 'ocean', 'forest', 'violet'], DEFAULT_SETTINGS.accent),
    language: normalizeChoice(source.language, ['en', 'tr'], DEFAULT_SETTINGS.language),
    keepAwake: asBoolean(source.keepAwake, DEFAULT_SETTINGS.keepAwake),
    batteryGuard: asBoolean(source.batteryGuard, DEFAULT_SETTINGS.batteryGuard),
    autoRestartServer: asBoolean(source.autoRestartServer, DEFAULT_SETTINGS.autoRestartServer),
    radioCountry: normalizeText(source.radioCountry, 2, DEFAULT_SETTINGS.radioCountry).toUpperCase() || 'TR',
    totalStarts: normalizeCounter(source.totalStarts),
    crashRecoveryCount: normalizeCounter(source.crashRecoveryCount),
    lastStartAt: Number.isFinite(Number(source.lastStartAt)) ? Number(source.lastStartAt) : null,
    lastCrashAt: Number.isFinite(Number(source.lastCrashAt)) ? Number(source.lastCrashAt) : null,
  };
}

/**
 * Small atomic JSON store for launcher settings. Writes to a temp file and
 * renames so a crash mid-write cannot leave a half-written config behind.
 */
export class ConfigStore {
  constructor(filePath, { defaultDataDir = '' } = {}) {
    this.filePath = filePath;
    this.defaultDataDir = defaultDataDir;
    this.data = normalizeSettings({}, { defaultDataDir });
  }

  load() {
    try {
      if (!fs.existsSync(this.filePath)) return this.data;
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      this.data = normalizeSettings(parsed, { defaultDataDir: this.defaultDataDir });
    } catch (error) {
      try {
        fs.renameSync(this.filePath, `${this.filePath}.corrupt-${Date.now()}`);
      } catch {
        // Best effort only: keep going with defaults.
      }
      this.data = normalizeSettings({}, { defaultDataDir: this.defaultDataDir });
      this.lastError = error;
    }
    return this.data;
  }

  get() {
    return { ...this.data };
  }

  patch(partial) {
    this.data = normalizeSettings(
      { ...this.data, ...(partial || {}) },
      { defaultDataDir: this.defaultDataDir },
    );
    this.save();
    return this.get();
  }

  replace(next) {
    this.data = normalizeSettings(next, { defaultDataDir: this.defaultDataDir });
    this.save();
    return this.get();
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temp = `${this.filePath}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(this.data, null, 2)}\n`, 'utf8');
    fs.renameSync(temp, this.filePath);
  }
}


/** True when the launcher must proxy the server to add TLS or LAN access control. */
export function securityNeedsProxy(settings) {
  if (!settings) return false;
  return Boolean(
    settings.tlsEnabled ||
      settings.authEnabled ||
      settings.adminTokenEnabled ||
      String(settings.allowlist || '').trim(),
  );
}
