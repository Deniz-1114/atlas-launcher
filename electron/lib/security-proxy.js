import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { certificateMaterial, generateCertificate } from './certificates.js';

const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT = 10;

export function normalizeRemoteAddress(value) {
  const raw = String(value || '');
  if (raw.startsWith('::ffff:')) return raw.slice(7);
  if (raw === '::1') return '127.0.0.1';
  return raw;
}

export function isLoopbackAddress(value) {
  const address = normalizeRemoteAddress(value);
  return address === '127.0.0.1' || address.startsWith('127.') || address === 'localhost';
}

export function parseAllowlist(raw) {
  const tokens = String(raw || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (!tokens.length) return null;
  const list = new net.BlockList();
  for (const token of tokens) {
    const [address, prefixRaw] = token.split('/');
    const family = net.isIP(address);
    if (!family) throw new Error(`Invalid IP or CIDR entry: ${token}`);
    if (prefixRaw === undefined) {
      list.addAddress(address, family === 4 ? 'ipv4' : 'ipv6');
      continue;
    }
    const prefix = Number.parseInt(prefixRaw, 10);
    const max = family === 4 ? 32 : 128;
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > max) {
      throw new Error(`Invalid CIDR prefix: ${token}`);
    }
    list.addSubnet(address, prefix, family === 4 ? 'ipv4' : 'ipv6');
  }
  return list;
}

export function addressAllowed(list, remoteAddress) {
  if (!list) return true;
  const address = normalizeRemoteAddress(remoteAddress);
  const family = net.isIP(address);
  if (!family) return false;
  return list.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function basicAuthValid(header, username, password) {
  if (!header || !username || !password) return false;
  const raw = String(header);
  if (!raw.toLowerCase().startsWith('basic ')) return false;
  let decoded = '';
  try {
    decoded = Buffer.from(raw.slice(6), 'base64').toString('utf8');
  } catch {
    return false;
  }
  const index = decoded.indexOf(':');
  if (index < 0) return false;
  return safeEqual(decoded.slice(0, index), username) && safeEqual(decoded.slice(index + 1), password);
}

export function isAdminProtected(req) {
  const method = String(req.method || 'GET').toUpperCase();
  const path = String(req.url || '/').split('?')[0];
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;
  if (path === '/backup' || path === '/api/backup') return true;
  if (path === '/api/backup' || path === '/backup/restore') return true;
  return false;
}

export function adminTokenFromRequest(req) {
  const headers = req.headers || {};
  const header = headers['x-atlas-token'];
  if (header) return String(header);
  const authorization = String(headers.authorization || '');
  if (authorization.toLowerCase().startsWith('bearer ')) return authorization.slice(7).trim();
  try {
    const url = new URL(String(req.url || '/'), 'http://atlas.local');
    return url.searchParams.get('token') || '';
  } catch {
    return '';
  }
}

export class SecurityProxy {
  constructor() {
    this.server = null;
    this.sockets = new Set();
    this.settings = null;
    this.target = null;
    this.listen = null;
    this.scheme = 'http';
    this.failures = new Map();
    this.certDir = null;
    this.cert = null;
  }

  get active() {
    return Boolean(this.server);
  }

  async start({ host, port, targetHost = '127.0.0.1', targetPort, settings, certDir }) {
    await this.stop();
    this.settings = { ...settings };
    this.target = { host: targetHost, port: targetPort };
    this.listen = { host, port };
    this.certDir = certDir;
    this.failures.clear();
    this.scheme = settings.tlsEnabled ? 'https' : 'http';
    let allowlist = null;
    try {
      allowlist = parseAllowlist(settings.allowlist);
    } catch (error) {
      throw new Error(error.message);
    }

    const handler = (req, res) => {
      const remote = req.socket.remoteAddress;
      if (!isLoopbackAddress(remote)) {
        if (!addressAllowed(allowlist, remote)) {
          res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Client IP is not in the Atlas allowlist' }));
          return;
        }
        if (settings.authEnabled && settings.authUsername && settings.authPassword) {
          const key = normalizeRemoteAddress(remote);
          const now = Date.now();
          const record = this.failures.get(key);
          if (record && record.blockedUntil > now) {
            res.writeHead(429, {
              'content-type': 'application/json; charset=utf-8',
              'retry-after': String(Math.ceil((record.blockedUntil - now) / 1000)),
            });
            res.end(JSON.stringify({ error: 'Too many failed login attempts. Try again later.' }));
            return;
          }
          if (!basicAuthValid(req.headers.authorization, settings.authUsername, settings.authPassword)) {
            if (settings.authRateLimit) {
              const next = record && record.resetAt > now
                ? { ...record, count: record.count + 1 }
                : { count: 1, resetAt: now + RATE_WINDOW_MS, blockedUntil: 0 };
              if (next.count >= RATE_LIMIT) next.blockedUntil = next.resetAt;
              this.failures.set(key, next);
            }
            res.writeHead(401, {
              'www-authenticate': 'Basic realm="Atlas Server", charset="UTF-8"',
              'content-type': 'application/json; charset=utf-8',
            });
            res.end(JSON.stringify({ error: 'Authentication required' }));
            return;
          }
          this.failures.delete(key);
        }
        if (settings.adminTokenEnabled && settings.adminToken && isAdminProtected(req) && !safeEqual(adminTokenFromRequest(req), settings.adminToken)) {
          res.writeHead(401, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'A valid Atlas admin token is required for this request' }));
          return;
        }
      }
      this.forward(req, res, remote);
    };

    const options = {};
    if (settings.tlsEnabled) {
      this.cert = await generateCertificate(certDir);
      const material = certificateMaterial(certDir);
      options.key = material.key;
      options.cert = material.cert;
      this.server = https.createServer(options, handler);
    } else {
      this.server = http.createServer(handler);
    }
    this.server.on('connection', (socket) => {
      this.sockets.add(socket);
      socket.on('close', () => this.sockets.delete(socket));
    });
    this.server.on('clientError', (_error, socket) => {
      try { socket.destroy(); } catch {}
    });
    await new Promise((resolve, reject) => {
      const onError = (error) => {
        this.server?.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        this.server?.off('error', onError);
        resolve();
      };
      this.server.once('error', onError);
      this.server.once('listening', onListening);
      this.server.listen(port, host);
    });
    return this.status();
  }

  forward(req, res, remote) {
    if (!this.target) {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Atlas Server is not running' }));
      return;
    }
    const headers = { ...req.headers, host: `${this.target.host}:${this.target.port}` };
    headers['x-forwarded-for'] = [headers['x-forwarded-for'], normalizeRemoteAddress(remote)].filter(Boolean).join(', ');
    headers['x-forwarded-proto'] = this.scheme;
    const upstream = http.request(
      {
        host: this.target.host,
        port: this.target.port,
        method: req.method,
        path: req.url,
        headers,
      },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    upstream.on('error', (error) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: `Atlas Server proxy error: ${error.message}` }));
    });
    req.pipe(upstream);
  }

  status() {
    const host = this.listen?.host === '0.0.0.0' ? '127.0.0.1' : this.listen?.host || '127.0.0.1';
    let port = this.listen?.port || null;
    if (!port && this.server && typeof this.server.address === 'function') {
      const address = this.server.address();
      if (address && typeof address === 'object') port = address.port;
    }
    return {
      active: this.active,
      scheme: this.scheme,
      host,
      port,
      url: this.active && port ? `${this.scheme}://${host}:${port}/` : null,
      certificate: this.settings?.tlsEnabled ? this.cert : null,
    };
  }

  async stop() {
    const server = this.server;
    this.server = null;
    if (!server) return;
    for (const socket of this.sockets) {
      try { socket.destroy(); } catch {}
    }
    this.sockets.clear();
    await new Promise((resolve) => {
      try {
        server.close(() => resolve());
        setTimeout(resolve, 1200);
      } catch {
        resolve();
      }
    });
  }
}

export function describeCertificateFile(file) {
  if (!file || !fs.existsSync(file)) return null;
  try {
    const x509 = new crypto.X509Certificate(fs.readFileSync(file));
    return {
      fingerprint: x509.fingerprint256,
      subject: x509.subject,
      validTo: x509.validTo,
      san: x509.subjectAltName || '',
    };
  } catch {
    return null;
  }
}
