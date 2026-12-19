import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const MAX_RESPONSE = 32 * 1024 * 1024;

function ensurePath(raw) {
  const value = String(raw || '');
  if (!value.startsWith('/') || value.startsWith('//')) throw new Error('Invalid Atlas API path');
  return value;
}

// atlas-server mounts its JSON API under /api, while /health is a root route.
// Callers use server-relative paths, and already-prefixed paths stay valid so a
// few direct /api/backup calls cannot turn into /api/api/backup.
function withApiPrefix(raw) {
  const value = ensurePath(raw);
  if (value === '/health' || value.startsWith('/health?')) return value;
  if (value === '/api' || value.startsWith('/api/')) {
    return `/api${value.slice(4) || '/'}`;
  }
  return `/api${value}`;
}

function requestOptions(server, apiPath) {
  const base = new URL(server.apiBase());
  return {
    hostname: base.hostname,
    port: Number(base.port),
    path: withApiPrefix(apiPath),
    headers: { 'User-Agent': 'Atlas-Launcher', Accept: 'application/json' },
  };
}

/** Small JSON client for the local atlas-server. Loopback is never authenticated. */
export function apiRequest(server, apiPath, { method = 'GET', body = null, headers = {}, timeout = 20_000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!server?.apiAvailable()) {
      reject(new Error('Atlas Server is not running.'));
      return;
    }
    const payload = body === null || body === undefined
      ? null
      : Buffer.isBuffer(body)
        ? body
        : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const options = requestOptions(server, apiPath);
    options.method = String(method || 'GET').toUpperCase();
    options.headers = { ...options.headers, ...headers };
    if (payload) {
      options.headers['content-type'] = options.headers['content-type'] || 'application/json';
      options.headers['content-length'] = String(payload.length);
    }
    const req = http.request(options, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_RESPONSE) {
          req.destroy(new Error('Atlas response is too large'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = text;
        }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
          return;
        }
        const message = data && typeof data === 'object' && data.error
          ? data.error
          : typeof data === 'string' && data
            ? data.slice(0, 500)
            : `Atlas API returned HTTP ${res.statusCode}`;
        const error = new Error(message);
        error.status = res.statusCode;
        error.data = data;
        reject(error);
      });
    });
    req.setTimeout(timeout, () => req.destroy(new Error('Atlas API request timed out')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

/** Stream a local file into the server's media folder without buffering it. */
export function uploadMediaFile(server, filePath) {
  return new Promise((resolve, reject) => {
    if (!server?.apiAvailable()) {
      reject(new Error('Atlas Server is not running.'));
      return;
    }
    let stats;
    try {
      stats = fs.statSync(filePath);
    } catch (error) {
      reject(error);
      return;
    }
    if (!stats.isFile()) {
      reject(new Error('Choose an audio or video file.'));
      return;
    }
    const name = path.basename(filePath);
    const options = requestOptions(server, '/media/upload');
    options.method = 'POST';
    options.headers = {
      ...options.headers,
      'content-type': 'application/octet-stream',
      'content-length': String(stats.size),
      'x-file-name': encodeURIComponent(name),
    };
    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(data);
        else reject(new Error(data?.error || `Upload failed (HTTP ${res.statusCode})`));
      });
    });
    req.setTimeout(120_000, () => req.destroy(new Error('Upload timed out')));
    req.on('error', reject);
    fs.createReadStream(filePath).on('error', reject).pipe(req);
  });
}

/** Fetch a binary/text response, e.g. the JSON backup. */
export function apiDownload(server, apiPath, timeout = 30_000) {
  return new Promise((resolve, reject) => {
    if (!server?.apiAvailable()) {
      reject(new Error('Atlas Server is not running.'));
      return;
    }
    const options = requestOptions(server, apiPath);
    const req = http.request(options, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > 64 * 1024 * 1024) {
          req.destroy(new Error('Backup is too large'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(buffer);
        else reject(new Error(buffer.toString('utf8').slice(0, 500) || `HTTP ${res.statusCode}`));
      });
    });
    req.setTimeout(timeout, () => req.destroy(new Error('Download timed out')));
    req.on('error', reject);
    req.end();
  });
}
