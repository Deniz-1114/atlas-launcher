import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  normalizeRemoteAddress,
  isLoopbackAddress,
  parseAllowlist,
  addressAllowed,
  basicAuthValid,
  isAdminProtected,
  adminTokenFromRequest,
} from '../electron/lib/security-proxy.js';
import {
  generateCertificate,
  readCertificate,
  importCertificate,
  exportCertificate,
} from '../electron/lib/certificates.js';
import { securityNeedsProxy } from '../electron/lib/config-store.js';

test('remote addresses normalize IPv6 loopback and mapped IPv4', () => {
  assert.equal(normalizeRemoteAddress('::ffff:192.168.1.9'), '192.168.1.9');
  assert.equal(normalizeRemoteAddress('::1'), '127.0.0.1');
  assert.equal(isLoopbackAddress('::1'), true);
  assert.equal(isLoopbackAddress('127.0.0.42'), true);
  assert.equal(isLoopbackAddress('192.168.1.9'), false);
});

test('allowlist accepts exact addresses and CIDR ranges', () => {
  const list = parseAllowlist('192.168.1.0/24, 10.0.0.5, 2001:db8::/32');
  assert.ok(list);
  assert.equal(addressAllowed(list, '192.168.1.44'), true);
  assert.equal(addressAllowed(list, '10.0.0.5'), true);
  assert.equal(addressAllowed(list, '10.0.0.6'), false);
  assert.equal(addressAllowed(list, '2001:db8::9'), true);
  assert.equal(addressAllowed(parseAllowlist(''), '203.0.113.9'), true, 'empty list allows everyone');
  assert.throws(() => parseAllowlist('not-an-ip'), /Invalid IP or CIDR/);
  assert.throws(() => parseAllowlist('192.168.1.1/64'), /Invalid CIDR prefix/);
});

test('basic auth compares both credentials without throwing on mismatch lengths', () => {
  const header = `Basic ${Buffer.from('atlas:s3cret-pass').toString('base64')}`;
  assert.equal(basicAuthValid(header, 'atlas', 's3cret-pass'), true);
  assert.equal(basicAuthValid(header, 'atlas', 'wrong'), false);
  assert.equal(basicAuthValid(header, 'other', 's3cret-pass'), false);
  assert.equal(basicAuthValid('Bearer abc', 'atlas', 's3cret-pass'), false);
  assert.equal(basicAuthValid(`Basic ${Buffer.from('no-colon').toString('base64')}`, 'atlas', 'x'), false);
  assert.equal(basicAuthValid(null, 'atlas', 'x'), false);
});

test('admin protection covers writes and backup downloads', () => {
  assert.equal(isAdminProtected({ method: 'POST', url: '/live/reload' }), true);
  assert.equal(isAdminProtected({ method: 'GET', url: '/backup?download=1' }), true);
  assert.equal(isAdminProtected({ method: 'GET', url: '/live/channels' }), false);
  assert.equal(
    adminTokenFromRequest({ headers: { 'x-atlas-token': 'abc' }, url: '/' }),
    'abc',
  );
  assert.equal(
    adminTokenFromRequest({ headers: { authorization: 'Bearer xyz' }, url: '/' }),
    'xyz',
  );
  assert.equal(adminTokenFromRequest({ headers: {}, url: '/backup?token=q1' }), 'q1');
});

test('security proxy is required for auth, allowlists, tokens and TLS', () => {
  assert.equal(securityNeedsProxy({}), false);
  assert.equal(securityNeedsProxy({ authEnabled: true }), true);
  assert.equal(securityNeedsProxy({ adminTokenEnabled: true }), true);
  assert.equal(securityNeedsProxy({ tlsEnabled: true }), true);
  assert.equal(securityNeedsProxy({ allowlist: '192.168.0.0/16' }), true);
  assert.equal(securityNeedsProxy({ allowlist: '   ' }), false);
});

test('certificate generation creates a readable matching self-signed certificate', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-cert-'));
  try {
    const info = await generateCertificate(dir);
    assert.equal(info.exists, true);
    assert.match(info.fingerprint, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    assert.match(info.san, /DNS:localhost/);
    assert.match(info.san, /127\.0\.0\.1/);
    assert.equal(info.selfSigned, true);
    assert.equal(info.expired, false);
    assert.match(info.subject, /CN=Atlas Server/);

    const again = await generateCertificate(dir);
    assert.equal(again.fingerprint, info.fingerprint, 'existing certificate is reused');

    const read = readCertificate(dir);
    assert.equal(read.exists, true);

    const exported = path.join(dir, 'exported.crt');
    exportCertificate(dir, exported);
    assert.equal(fs.readFileSync(exported, 'utf8'), fs.readFileSync(path.join(dir, 'atlas-server.crt'), 'utf8'));

    const imported = path.join(dir, 'imported');
    const importedInfo = importCertificate(imported, path.join(dir, 'atlas-server.crt'), path.join(dir, 'atlas-server.key'));
    assert.equal(importedInfo.fingerprint, info.fingerprint);

    const badKey = path.join(dir, 'bad.key');
    fs.writeFileSync(badKey, 'not a key');
    assert.throws(() => importCertificate(imported, path.join(dir, 'atlas-server.crt'), badKey));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('security proxy forwards loopback traffic and can terminate TLS', async () => {
  const { createServer } = await import('node:http');
  const { createServer: createTlsServer } = await import('node:https');
  const { SecurityProxy } = await import('../electron/lib/security-proxy.js');
  const target = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ path: req.url, host: req.headers.host, forwarded: req.headers['x-forwarded-for'] || '' }));
  });
  await new Promise((resolve) => target.listen(0, '127.0.0.1', resolve));
  const targetPort = target.address().port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-proxy-'));
  const proxy = new SecurityProxy();
  try {
    const status = await proxy.start({
      host: '127.0.0.1',
      port: 0,
      targetHost: '127.0.0.1',
      targetPort,
      certDir: dir,
      settings: { authEnabled: false, adminTokenEnabled: false, allowlist: '', tlsEnabled: false },
    });
    assert.equal(status.scheme, 'http');
    const payload = await new Promise((resolve, reject) => {
      import('node:http').then(({ get }) => {
        get({ host: '127.0.0.1', port: status.port, path: '/health' }, (res) => {
          let body = '';
          res.on('data', (chunk) => { body += chunk; });
          res.on('end', () => resolve({ status: res.statusCode, body }));
        }).on('error', reject);
      });
    });
    assert.equal(payload.status, 200);
    const parsed = JSON.parse(payload.body);
    assert.equal(parsed.path, '/health');
    assert.equal(parsed.host, `127.0.0.1:${targetPort}`);
    assert.equal(parsed.forwarded, '127.0.0.1');

    const tlsStatus = await proxy.start({
      host: '127.0.0.1',
      port: 0,
      targetHost: '127.0.0.1',
      targetPort,
      certDir: dir,
      settings: { authEnabled: false, adminTokenEnabled: false, allowlist: '', tlsEnabled: true },
    });
    assert.equal(tlsStatus.scheme, 'https');
    assert.ok(tlsStatus.certificate?.fingerprint);
    const tlsPayload = await new Promise((resolve, reject) => {
      import('node:https').then(({ get }) => {
        get({ host: '127.0.0.1', port: tlsStatus.port, path: '/live/channels', rejectUnauthorized: false }, (res) => {
          let body = '';
          res.on('data', (chunk) => { body += chunk; });
          res.on('end', () => resolve({ status: res.statusCode, body }));
        }).on('error', reject);
      });
    });
    assert.equal(tlsPayload.status, 200);
    assert.equal(JSON.parse(tlsPayload.body).path, '/live/channels');
  } finally {
    await proxy.stop();
    await new Promise((resolve) => target.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
