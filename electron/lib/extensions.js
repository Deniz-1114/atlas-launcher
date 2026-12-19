import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import * as tar from 'tar';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const EXTENSION_REPO = 'Deniz-1114/atlas-extensions';
export const EXTENSION_REPO_URL = `https://github.com/${EXTENSION_REPO}`;
const REPO_API = `https://api.github.com/repos/${EXTENSION_REPO}`;
const ARCHIVE_URL = `https://codeload.github.com/${EXTENSION_REPO}/tar.gz`;
const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;
const MAX_HELPER_OUTPUT = 8 * 1024 * 1024;
const MAX_LOG_FILE = 512 * 1024;
const MAX_LOG_FILES = 6;

const PY_PROBE = [
  'import json, struct, sys',
  'print(json.dumps({"version": ".".join(map(str, sys.version_info[:3])), "bits": struct.calcsize("P") * 8}))',
].join('; ');

export class ExtensionError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ExtensionError';
    this.code = code;
    this.details = details;
  }
}

export function currentOs() {
  return process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux';
}

export function currentArch() {
  return process.arch === 'arm64' ? 'arm64' : 'x64';
}

export function platformKey(osName, architecture) {
  return `${osName}-${architecture}`;
}

export function safeExtensionId(value) {
  const id = String(value || '').trim();
  if (!/^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/i.test(id)) {
    throw new ExtensionError('INVALID_EXTENSION_ID', 'That extension identifier is not valid.');
  }
  return id;
}

function contained(root, candidate, label = 'path') {
  const base = path.resolve(root);
  const target = path.resolve(base, candidate);
  const relative = path.relative(base, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new ExtensionError('UNSAFE_PATH', `Refusing an unsafe ${label}.`, { path: candidate });
  }
  return target;
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function fileExists(file) {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

function dirExists(dir) {
  try { return fs.statSync(dir).isDirectory(); } catch { return false; }
}

async function download(url, { maxBytes = MAX_ARCHIVE_BYTES, timeout = 120_000 } = {}) {
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
    headers: { 'User-Agent': 'Atlas-Launcher', Accept: 'application/octet-stream' },
  });
  if (!response.ok) {
    throw new ExtensionError('DOWNLOAD_FAILED', `Download failed with HTTP ${response.status}.`, { url });
  }
  const length = Number(response.headers.get('content-length') || 0);
  if (length > maxBytes) throw new ExtensionError('DOWNLOAD_TOO_LARGE', 'The download is larger than expected.');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > maxBytes) throw new ExtensionError('DOWNLOAD_TOO_LARGE', 'The download is larger than expected.');
  return buffer;
}

export function parseHelperJson(stdout, stderr = '') {
  for (const text of [stdout, stderr]) {
    const value = String(text || '').trim();
    if (!value) continue;
    const start = value.indexOf('{');
    const end = value.lastIndexOf('}');
    if (start < 0 || end <= start) continue;
    try {
      const parsed = JSON.parse(value.slice(start, end + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {}
  }
  return null;
}

export function loopbackHealthUrl(raw) {
  const parsed = new URL(String(raw || ''));
  if (parsed.protocol !== 'http:') throw new ExtensionError('UNSAFE_HEALTH_URL', 'Health checks must use loopback HTTP.');
  const host = parsed.hostname.toLowerCase();
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
    throw new ExtensionError('UNSAFE_HEALTH_URL', 'Health checks must stay on loopback.', { host });
  }
  return parsed;
}

async function checkHealth(action) {
  const url = loopbackHealthUrl(action?.url);
  const timeout = Math.min(15_000, Math.max(500, Number(action?.timeoutMs) || 5_000));
  const maxBytes = Math.min(256 * 1024, Math.max(1024, Number(action?.maxResponseBytes) || 65_536));
  return new Promise((resolve, reject) => {
    const req = http.get({
      hostname: url.hostname,
      port: Number(url.port) || 80,
      path: `${url.pathname}${url.search}`,
      timeout,
      headers: { 'User-Agent': 'Atlas-Launcher', Accept: 'application/json' },
    }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new ExtensionError('HEALTH_FAILED', `Health check returned HTTP ${res.statusCode}.`));
        return;
      }
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          req.destroy(new ExtensionError('HEALTH_TOO_LARGE', 'Health response is too large.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        let data = null;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch {
          reject(new ExtensionError('HEALTH_INVALID', 'Health check did not return JSON.'));
          return;
        }
        const expect = action?.expect;
        if (expect && String(data?.[expect.field]) !== String(expect.equals)) {
          reject(new ExtensionError('HEALTH_UNHEALTHY', 'The extension reported an unhealthy status.'));
          return;
        }
        resolve({ ok: true, checkedAt: new Date().toISOString(), data });
      });
    });
    req.on('timeout', () => req.destroy(new ExtensionError('HEALTH_TIMEOUT', 'Health check timed out.')));
    req.on('error', reject);
  });
}

async function probePython(command, args) {
  const { stdout } = await execFileAsync(command, [...args, '-c', PY_PROBE], {
    timeout: 5_000,
    windowsHide: true,
    maxBuffer: 64 * 1024,
    env: { ...process.env, PYTHONNOUSERSITE: '1', PYTHONDONTWRITEBYTECODE: '1' },
  });
  const line = String(stdout || '').trim().split(/\r?\n/).pop() || '';
  const data = JSON.parse(line);
  const parts = String(data.version || '').split('.').map((part) => Number.parseInt(part, 10));
  if (!(parts[0] > 3 || (parts[0] === 3 && parts[1] >= 11))) {
    throw new ExtensionError('PYTHON_TOO_OLD', 'Python 3.11 or newer is required.');
  }
  if (Number(data.bits) !== 64) {
    throw new ExtensionError('PYTHON_NOT_64_BIT', 'A 64-bit Python interpreter is required.');
  }
  return { found: true, command, args, version: data.version, bits: data.bits };
}

export async function detectPython() {
  const candidates = process.platform === 'win32'
    ? [['py', ['-3']], ['py', ['-3.12']], ['py', ['-3.11']], ['python', []], ['python3', []]]
    : [['python3', []], ['python', []]];
  let failure = null;
  for (const [command, args] of candidates) {
    try {
      return await probePython(command, args);
    } catch (error) {
      failure = error;
    }
  }
  return {
    found: false,
    version: null,
    error: failure?.code === 'PYTHON_TOO_OLD'
      ? 'Python 3.11 or newer (64-bit) is required.'
      : 'Python 3.11 or newer (64-bit) was not found on PATH.',
  };
}

export class ExtensionManager {
  constructor({ userData, onChange = () => {} }) {
    this.root = path.join(userData, 'extensions');
    this.sourceRoot = path.join(this.root, 'source');
    this.rootsRoot = path.join(this.root, 'roots');
    const bundledVendor = path.join(__dirname, '..', 'vendor');
    const unpackedVendor = process.resourcesPath
      ? path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'vendor')
      : '';
    this.vendorRoot = unpackedVendor && dirExists(unpackedVendor) ? unpackedVendor : bundledVendor;
    this.onChange = onChange;
    this.pythonCache = null;
    this.processes = new Map();
    this.confirmations = new Map();
    this.downloading = null;
    this.lastHealth = new Map();
    fs.mkdirSync(this.root, { recursive: true });
  }

  rootsFor(rawId) {
    const id = safeExtensionId(rawId);
    const base = path.join(this.rootsRoot, id);
    return {
      program: path.join(base, 'program'),
      data: path.join(base, 'data'),
      cache: path.join(base, 'cache'),
      logs: path.join(base, 'logs'),
    };
  }

  sourceStatus() {
    const metaFile = path.join(this.sourceRoot, '.atlas-source.json');
    const ready = fileExists(path.join(this.sourceRoot, 'catalog.json'))
      && fileExists(path.join(this.sourceRoot, 'tools', 'atlas_ext', '__main__.py'))
      && fileExists(path.join(this.sourceRoot, 'schema', 'catalog.v1.schema.json'));
    let meta = null;
    if (ready) {
      try { meta = readJson(metaFile); } catch {}
    }
    return {
      ready,
      path: ready ? this.sourceRoot : null,
      downloadedAt: meta?.downloadedAt || null,
      archiveSha256: meta?.archiveSha256 || null,
      commit: meta?.commit || null,
    };
  }

  async pythonInfo(force = false) {
    if (force || !this.pythonCache) this.pythonCache = await detectPython();
    return this.pythonCache;
  }

  async latestCommit() {
    try {
      const response = await fetch(`${REPO_API}/commits/main`, {
        signal: AbortSignal.timeout(8_000),
        headers: { 'User-Agent': 'Atlas-Launcher', Accept: 'application/vnd.github+json' },
      });
      if (!response.ok) return null;
      const data = await response.json();
      return typeof data?.sha === 'string' ? data.sha : null;
    } catch {
      return null;
    }
  }

  async downloadSource({ force = false } = {}) {
    const current = this.sourceStatus();
    if (current.ready && !force) return { ...current, refreshed: false };
    if (this.downloading) return this.downloading;
    this.downloading = (async () => {
      const commit = await this.latestCommit();
      const url = commit ? `${ARCHIVE_URL}/${commit}` : `${ARCHIVE_URL}/refs/heads/main`;
      const buffer = await download(url);
      const archiveSha256 = sha256(buffer);
      if (current.ready && current.archiveSha256 === archiveSha256) {
        return { ...current, refreshed: false };
      }
      const staging = path.join(this.root, `source-next-${process.pid}-${Date.now()}`);
      fs.rmSync(staging, { recursive: true, force: true });
      fs.mkdirSync(staging, { recursive: true });
      const archiveFile = path.join(this.root, `source-${Date.now()}.tar.gz`);
      try {
        fs.writeFileSync(archiveFile, buffer, { mode: 0o600 });
        await tar.x({
          file: archiveFile,
          cwd: staging,
          strip: 1,
          preservePaths: false,
          filter: (entry) => {
            const resolved = path.resolve(staging, entry);
            const relative = path.relative(staging, resolved);
            return !relative.startsWith('..') && !path.isAbsolute(relative);
          },
        });
        if (!fileExists(path.join(staging, 'catalog.json'))
          || !fileExists(path.join(staging, 'tools', 'atlas_ext', '__main__.py'))
          || !fileExists(path.join(staging, 'schema', 'catalog.v1.schema.json'))) {
          throw new ExtensionError('SOURCE_INVALID', 'The extension catalog download did not contain the expected helper files.');
        }
        fs.writeFileSync(path.join(staging, '.atlas-source.json'), JSON.stringify({
          commit,
          archiveSha256,
          downloadedAt: new Date().toISOString(),
        }, null, 2));
        const previous = path.join(this.root, `source-old-${Date.now()}`);
        const hadPrevious = dirExists(this.sourceRoot);
        if (hadPrevious) fs.renameSync(this.sourceRoot, previous);
        try {
          fs.renameSync(staging, this.sourceRoot);
        } catch (error) {
          if (hadPrevious && dirExists(previous) && !dirExists(this.sourceRoot)) {
            try { fs.renameSync(previous, this.sourceRoot); } catch {}
          }
          throw error;
        }
        fs.rmSync(previous, { recursive: true, force: true });
      } finally {
        fs.rmSync(staging, { recursive: true, force: true });
        fs.rmSync(archiveFile, { force: true });
      }
      return { ...this.sourceStatus(), refreshed: true };
    })();
    try {
      return await this.downloading;
    } finally {
      this.downloading = null;
    }
  }

  manifestPath(entry) {
    if (!entry?.manifest || typeof entry.manifest !== 'string') {
      throw new ExtensionError('MANIFEST_MISSING', 'The catalog entry has no manifest path.');
    }
    return contained(this.sourceRoot, entry.manifest, 'manifest path');
  }

  catalogEntries() {
    if (!this.sourceStatus().ready) return [];
    const catalog = readJson(path.join(this.sourceRoot, 'catalog.json'));
    if (!catalog || !Array.isArray(catalog.extensions)) {
      throw new ExtensionError('CATALOG_INVALID', 'The extension catalog is not valid.');
    }
    const seen = new Set();
    return catalog.extensions.map((entry) => {
      if (!entry?.id || seen.has(entry.id)) {
        throw new ExtensionError('CATALOG_INVALID', 'The extension catalog contains duplicate or missing identifiers.');
      }
      seen.add(entry.id);
      const manifestFile = this.manifestPath(entry);
      const manifestRaw = fs.readFileSync(manifestFile);
      const actualSha = sha256(manifestRaw);
      const manifest = JSON.parse(manifestRaw.toString('utf8'));
      const integrity = actualSha === entry.manifestSha256
        && manifest.id === entry.id
        && manifest.version === entry.version;
      const target = (manifest.platforms || []).find((item) => platformKey(item.os, item.architecture) === platformKey(currentOs(), currentArch())) || null;
      const trust = manifest.security?.trustReview || null;
      const reviewed = trust?.status === 'reviewed' && Array.isArray(trust.reviewers) && trust.reviewers.length >= 2;
      const receipt = this.readReceipt(entry.id);
      const run = this.processes.get(entry.id) || null;
      const policy = manifest.unverifiedInstallation || null;
      const healthUrl = manifest.actions?.healthCheck?.url || null;
      let webUrl = null;
      try {
        if (healthUrl) webUrl = new URL(healthUrl).origin;
      } catch {}
      return {
        id: entry.id,
        name: entry.name || manifest.name || entry.id,
        version: entry.version || manifest.version,
        description: entry.description || manifest.description || '',
        projectUrl: entry.projectUrl || manifest.upstream?.url || null,
        license: manifest.license || null,
        status: entry.status || manifest.status,
        catalogStatus: entry.status || null,
        manifestStatus: manifest.status || null,
        platforms: entry.platforms || manifest.platforms || [],
        target,
        targetSupported: Boolean(target) && !['blocked', 'failed', 'unsupported'].includes(target.support) && !['blocked', 'failed'].includes(target.verification),
        targetVerified: Boolean(target) && target.support === 'supported' && target.verification === 'passed' && reviewed,
        trust,
        policy: policy ? {
          enabled: Boolean(policy.enabled),
          acknowledgementRequired: policy.acknowledgementRequired !== false,
          confirmationPhrase: policy.acknowledgementRequired === false ? null : (policy.confirmationPhrase || null),
          notes: policy.notes || '',
        } : null,
        integrity,
        manifestSha256: actualSha,
        expectedManifestSha256: entry.manifestSha256,
        installEnabled: manifest.actions?.install?.enabled !== false && manifest.actions?.start?.enabled !== false,
        healthUrl,
        webUrl,
        installed: receipt ? {
          version: receipt.version || null,
          installedAt: receipt.installedAt || null,
          operation: receipt.operation || null,
          mode: receipt.installationMode || null,
          support: receipt.platformSupport || null,
          verification: receipt.platformVerification || null,
          trust: receipt.trustReviewStatus || null,
        } : null,
        running: run ? {
          status: run.status,
          pid: run.child?.pid || null,
          startedAt: run.startedAt,
          health: run.health || null,
          error: run.error || null,
        } : null,
        updateAvailable: Boolean(receipt?.version && receipt.version !== (entry.version || manifest.version)),
        error: integrity ? null : 'The manifest hash does not match the catalog publish.',
      };
    });
  }

  readReceipt(rawId) {
    try {
      const file = path.join(this.rootsFor(rawId).program, 'atlas-extension-receipt.json');
      if (!fileExists(file)) return null;
      const receipt = readJson(file);
      return receipt?.format === 'atlas-extension-receipt-v1' ? receipt : null;
    } catch {
      return null;
    }
  }

  async status() {
    const python = await this.pythonInfo();
    const source = this.sourceStatus();
    let extensions = [];
    let catalog = null;
    let error = '';
    if (source.ready) {
      try {
        const catalogRaw = readJson(path.join(this.sourceRoot, 'catalog.json'));
        catalog = {
          schemaVersion: catalogRaw.schemaVersion || null,
          catalogVersion: catalogRaw.catalogVersion || null,
          updatedAt: catalogRaw.updatedAt || null,
        };
        extensions = this.catalogEntries();
      } catch (caught) {
        error = caught.message || String(caught);
      }
    }
    return {
      platform: { os: currentOs(), arch: currentArch(), windowsX64: currentOs() === 'windows' && currentArch() === 'x64' },
      python,
      source,
      catalog,
      extensions,
      repositoryUrl: EXTENSION_REPO_URL,
      error,
    };
  }

  async setup({ force = false } = {}) {
    const python = await this.pythonInfo(true);
    let source;
    try {
      source = await this.downloadSource({ force });
    } catch (caught) {
      throw new ExtensionError(caught.code || 'SOURCE_DOWNLOAD_FAILED', caught.message || 'Could not download the extension catalog.', { cause: String(caught) });
    }
    let validation = null;
    if (python.found) {
      try {
        const result = await this.runHelper(['validate'], { timeout: 120_000 });
        validation = result;
      } catch (caught) {
        validation = { ok: false, error: caught.message, details: caught.details || null };
      }
    }
    const status = await this.status();
    return { ...status, source, validation };
  }

  async manifestFor(id) {
    if (!this.sourceStatus().ready) throw new ExtensionError('SOURCE_NOT_READY', 'Download the extension catalog first.');
    const catalog = readJson(path.join(this.sourceRoot, 'catalog.json'));
    const entry = (catalog.extensions || []).find((item) => item.id === id);
    if (!entry) throw new ExtensionError('EXTENSION_NOT_FOUND', 'That extension is not in the catalog.');
    const file = this.manifestPath(entry);
    const raw = fs.readFileSync(file);
    const manifest = JSON.parse(raw.toString('utf8'));
    const actualSha = sha256(raw);
    if (actualSha !== entry.manifestSha256 || manifest.id !== entry.id || manifest.version !== entry.version) {
      throw new ExtensionError('MANIFEST_INTEGRITY', 'The manifest does not match the catalog hash.');
    }
    return { entry, file, manifest };
  }

  helperEnv() {
    return {
      ...process.env,
      PYTHONPATH: [path.join(this.sourceRoot, 'tools'), this.vendorRoot].join(path.delimiter),
      PYTHONNOUSERSITE: '1',
      PYTHONDONTWRITEBYTECODE: '1',
      PYTHONUTF8: '1',
      PYTHONIOENCODING: 'utf-8',
    };
  }

  async runHelper(args, { timeout = 300_000 } = {}) {
    const python = await this.pythonInfo();
    if (!python.found) throw new ExtensionError('PYTHON_MISSING', python.error || 'Python 3.11 or newer is required.');
    try {
      const { stdout, stderr } = await execFileAsync(
        python.command,
        [...python.args, '-m', 'atlas_ext', ...args],
        {
          cwd: this.sourceRoot,
          env: this.helperEnv(),
          timeout,
          maxBuffer: MAX_HELPER_OUTPUT,
          windowsHide: true,
        },
      );
      const parsed = parseHelperJson(stdout, stderr);
      if (!parsed) throw new ExtensionError('HELPER_INVALID_OUTPUT', 'The extension helper returned no JSON.', { stdout: String(stdout).slice(0, 500) });
      return parsed;
    } catch (caught) {
      if (caught instanceof ExtensionError) throw caught;
      const parsed = parseHelperJson(caught.stdout || '', caught.stderr || '');
      const detail = parsed?.error;
      const code = detail?.code || (caught.killed ? 'HELPER_TIMEOUT' : 'HELPER_FAILED');
      const message = detail?.message || caught.message || 'The extension helper failed.';
      throw new ExtensionError(code, message, detail?.details || {});
    }
  }

  helperRootArgs(roots) {
    return [
      '--program', roots.program,
      '--data', roots.data,
      '--cache', roots.cache,
      '--logs', roots.logs,
    ];
  }

  async install(rawId, { confirmation = '', update = null } = {}) {
    const id = safeExtensionId(rawId);
    if (this.processes.get(id)?.status === 'running') {
      throw new ExtensionError('EXTENSION_RUNNING', 'Stop the extension before installing or updating it.');
    }
    await this.downloadSource();
    const { entry, file, manifest } = await this.manifestFor(id);
    if (manifest.status !== 'installable') throw new ExtensionError('NOT_INSTALLABLE', 'This extension is not installable.');
    const target = (manifest.platforms || []).find((item) => platformKey(item.os, item.architecture) === platformKey(currentOs(), currentArch()));
    if (!target) throw new ExtensionError('PLATFORM_UNSUPPORTED', 'This extension does not support this computer.');
    if (['blocked', 'failed', 'unsupported'].includes(target.support) || ['blocked', 'failed'].includes(target.verification)) {
      throw new ExtensionError('PLATFORM_BLOCKED', 'This target is blocked or failed and cannot be installed.');
    }
    const policy = manifest.unverifiedInstallation;
    const review = manifest.security?.trustReview || {};
    const reviewed = review.status === 'reviewed' && Array.isArray(review.reviewers) && review.reviewers.length >= 2;
    const requires = !(target.support === 'supported' && target.verification === 'passed' && reviewed);
    if (requires) {
      if (!policy?.enabled) throw new ExtensionError('POLICY_REQUIRED', 'This target has no unverified-installation policy.');
      if (policy.acknowledgementRequired !== false) {
        const phrase = String(policy.confirmationPhrase || '');
        if (!phrase || confirmation !== phrase) {
          throw new ExtensionError('ACK_REQUIRED', 'Exact typed acknowledgement is required.', {
            requiredPhrase: phrase,
            notes: policy.notes || '',
          });
        }
      }
    }
    const roots = this.rootsFor(id);
    for (const dir of Object.values(roots)) fs.mkdirSync(dir, { recursive: true });
    const args = ['install', '--manifest', file, '--os', target.os, '--arch', target.architecture, ...this.helperRootArgs(roots)];
    const receipt = this.readReceipt(id);
    const updating = update === null ? Boolean(receipt) : Boolean(update);
    if (updating) args.push('--update');
    if (confirmation) {
      args.push('--accept-unverified', confirmation);
      this.confirmations.set(id, confirmation);
    }
    const result = await this.runHelper(args, { timeout: 20 * 60_000 });
    this.emitChange();
    return { ok: true, installed: this.readReceipt(id), result, status: await this.status() };
  }

  async start(rawId, { confirmation = '' } = {}) {
    const id = safeExtensionId(rawId);
    const roots = this.rootsFor(id);
    const receipt = this.readReceipt(id);
    if (!receipt) throw new ExtensionError('NOT_INSTALLED', 'Install the extension first.');
    if (this.processes.get(id)?.status === 'running') return this.processSnapshot(id);
    if (currentOs() !== 'windows') throw new ExtensionError('PLATFORM_UNSUPPORTED', 'The extension process runner currently requires native Windows.');
    const { entry, file, manifest } = await this.manifestFor(id);
    if (receipt.version && receipt.version !== manifest.version) {
      throw new ExtensionError('UPDATE_REQUIRED', 'Update the installed extension before starting it again.');
    }
    const target = (manifest.platforms || []).find((item) => platformKey(item.os, item.architecture) === platformKey('windows', currentArch()));
    if (!target) throw new ExtensionError('PLATFORM_UNSUPPORTED', 'This extension does not support this Windows architecture.');
    const python = await this.pythonInfo();
    if (!python.found) throw new ExtensionError('PYTHON_MISSING', python.error || 'Python 3.11 or newer is required.');
    const args = ['-m', 'atlas_ext', 'run', '--manifest', file, '--os', target.os, '--arch', target.architecture, ...this.helperRootArgs(roots)];
    const accepted = confirmation || this.confirmations.get(id) || '';
    if (accepted) {
      args.push('--accept-unverified', accepted);
      this.confirmations.set(id, accepted);
    }
    const logFile = path.join(roots.logs, 'starter-run.log');
    fs.mkdirSync(roots.logs, { recursive: true });
    const child = spawn(python.command, [...python.args, ...args], {
      cwd: this.sourceRoot,
      env: this.helperEnv(),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const run = {
      child,
      startedAt: new Date().toISOString(),
      status: 'starting',
      lines: [],
      logFile,
      health: null,
      error: null,
    };
    this.processes.set(id, run);
    run.healthTimer = setInterval(() => {
      if (run.status === 'running') this.refreshHealth(id).catch(() => {});
    }, 30_000);
    this.appendRunLog(run, `Starting ${id} (${entry.version})`);
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        clearInterval(run.healthTimer);
        try { child.kill(); } catch {}
        run.status = 'failed';
        run.error = 'Timed out waiting for the extension health check.';
        this.emitChange();
        reject(new ExtensionError('START_TIMEOUT', run.error));
      }, 120_000);
      const handleLine = (line) => {
        if (!line.trim()) return;
        this.appendRunLog(run, line);
        const parsed = parseHelperJson(line, '');
        if (parsed?.status === 'running' && parsed?.runner) {
          run.health = parsed.runner.health || null;
          run.status = 'running';
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            this.emitChange();
            resolve(this.processSnapshot(id));
          }
        } else if (parsed?.error) {
          run.error = parsed.error.message || 'The extension failed to start.';
        }
      };
      let stdoutBuffer = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        stdoutBuffer += chunk;
        const lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() || '';
        for (const line of lines) handleLine(line);
      });
      let stderrBuffer = '';
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk) => {
        stderrBuffer += chunk;
        const lines = stderrBuffer.split(/\r?\n/);
        stderrBuffer = lines.pop() || '';
        for (const line of lines) this.appendRunLog(run, line);
      });
      child.once('error', (error) => {
        clearInterval(run.healthTimer);
        run.status = 'failed';
        run.error = error.message;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          this.emitChange();
          reject(new ExtensionError('START_FAILED', error.message));
        }
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        clearInterval(run.healthTimer);
        const wasRunning = run.status === 'running';
        run.status = code === 0 ? 'stopped' : 'failed';
        if (code !== 0) run.error = run.error || `The extension process exited with code ${code}.`;
        this.appendRunLog(run, `Process exited with code ${code}.`);
        if (!settled) {
          settled = true;
          reject(new ExtensionError('START_FAILED', run.error || 'The extension exited before it became healthy.', { code }));
        } else if (wasRunning) {
          this.emitChange();
        }
      });
    });
  }

  appendRunLog(run, line) {
    const text = `[${new Date().toISOString()}] ${line}\n`;
    run.lines.push(text);
    if (run.lines.length > 500) run.lines.shift();
    try {
      fs.appendFileSync(run.logFile, text);
      const stats = fs.statSync(run.logFile);
      if (stats.size > MAX_LOG_FILE) {
        const tail = fs.readFileSync(run.logFile, 'utf8').slice(-MAX_LOG_FILE);
        fs.writeFileSync(run.logFile, tail);
      }
    } catch {}
  }

  processSnapshot(id) {
    const run = this.processes.get(id);
    if (!run) return null;
    return {
      status: run.status,
      pid: run.child?.pid || null,
      startedAt: run.startedAt,
      health: run.health || null,
      error: run.error || null,
    };
  }

  async stop(rawId) {
    const id = safeExtensionId(rawId);
    const run = this.processes.get(id);
    if (!run) return { ok: true, alreadyStopped: true };
    const child = run.child;
    clearInterval(run.healthTimer);
    run.status = 'stopping';
    this.emitChange();
    await new Promise((resolve) => {
      if (!child || child.exitCode !== null) { resolve(); return; }
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      child.once('exit', finish);
      try { child.kill(); } catch { finish(); }
      setTimeout(() => {
        if (!done && child.exitCode === null) {
          try { child.kill('SIGKILL'); } catch {}
        }
        finish();
      }, 12_000);
    });
    run.status = 'stopped';
    this.processes.delete(id);
    this.appendRunLog(run, 'Stopped by Atlas Launcher.');
    this.emitChange();
    return { ok: true, stopped: true };
  }

  async uninstall(rawId) {
    const id = safeExtensionId(rawId);
    await this.stop(id).catch(() => {});
    if (!this.readReceipt(id)) throw new ExtensionError('NOT_INSTALLED', 'Install the extension before uninstalling it.');
    const { file, manifest } = await this.manifestFor(id);
    const roots = this.rootsFor(id);
    const result = await this.runHelper([
      'uninstall', '--manifest', file, ...this.helperRootArgs(roots),
    ], { timeout: 120_000 });
    this.confirmations.delete(id);
    this.emitChange();
    return { ok: true, result, status: await this.status(), preservedData: roots.data };
  }

  async refreshHealth(rawId) {
    const id = safeExtensionId(rawId);
    const run = this.processes.get(id);
    if (!run || run.status !== 'running') return null;
    try {
      const { manifest } = await this.manifestFor(id);
      const health = await checkHealth(manifest.actions.healthCheck);
      run.health = health;
      this.lastHealth.set(id, health);
      this.emitChange();
      return health;
    } catch (error) {
      run.health = { ok: false, checkedAt: new Date().toISOString(), error: error.message };
      return run.health;
    }
  }

  async logs(rawId) {
    const id = safeExtensionId(rawId);
    const roots = this.rootsFor(id);
    const run = this.processes.get(id);
    const files = [];
    if (dirExists(roots.logs)) {
      for (const name of fs.readdirSync(roots.logs).slice(-MAX_LOG_FILES)) {
        const file = path.join(roots.logs, name);
        try {
          if (!fs.statSync(file).isFile()) continue;
          files.push({ name, text: fs.readFileSync(file, 'utf8').slice(-MAX_LOG_FILE) });
        } catch {}
      }
    }
    return {
      running: Boolean(run),
      lines: run?.lines?.slice(-200) || [],
      files,
    };
  }

  emitChange() {
    try { this.onChange(); } catch {}
  }

  async shutdown() {
    const ids = [...this.processes.keys()];
    await Promise.all(ids.map((id) => this.stop(id).catch(() => {})));
  }
}
