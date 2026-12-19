import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import selfsigned from 'selfsigned';

const CERT_FILE = 'atlas-server.crt';
const KEY_FILE = 'atlas-server.key';

export function certificatePaths(dir) {
  return {
    dir,
    cert: path.join(dir, CERT_FILE),
    key: path.join(dir, KEY_FILE),
  };
}

function localNames() {
  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 7, ip: '127.0.0.1' },
    { type: 7, ip: '::1' },
  ];
  const seen = new Set(altNames.filter((entry) => entry.value).map((entry) => entry.value));
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (!entry.address || entry.internal) continue;
      if (seen.has(entry.address)) continue;
      seen.add(entry.address);
      altNames.push({ type: 7, ip: entry.address });
    }
  }
  return altNames;
}

function describe(certPath, keyPath) {
  const pem = fs.readFileSync(certPath, 'utf8');
  const x509 = new crypto.X509Certificate(pem);
  return {
    exists: true,
    certPath,
    keyPath,
    fingerprint: x509.fingerprint256,
    subject: x509.subject,
    issuer: x509.issuer,
    validFrom: x509.validFrom,
    validTo: x509.validTo,
    expired: new Date(x509.validTo).getTime() < Date.now(),
    san: x509.subjectAltName || '',
    selfSigned: x509.subject === x509.issuer,
  };
}

/** Generate a self-signed certificate covering every current LAN address. */
export async function generateCertificate(dir, { force = false } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const paths = certificatePaths(dir);
  if (!force && fs.existsSync(paths.cert) && fs.existsSync(paths.key)) {
    return describe(paths.cert, paths.key);
  }
  const altNames = localNames();
  const pems = await selfsigned.generate(
    [
      { name: 'commonName', value: 'Atlas Server' },
      { name: 'organizationName', value: 'Atlas' },
    ],
    {
      days: 3650,
      keySize: 2048,
      algorithm: 'sha256',
      extensions: [
        { name: 'basicConstraints', cA: false },
        { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
        { name: 'extKeyUsage', serverAuth: true },
        { name: 'subjectAltName', altNames },
      ],
    },
  );
  fs.writeFileSync(paths.cert, pems.cert, { mode: 0o644 });
  fs.writeFileSync(paths.key, pems.private, { mode: 0o600 });
  return describe(paths.cert, paths.key);
}

export function readCertificate(dir) {
  const paths = certificatePaths(dir);
  if (!fs.existsSync(paths.cert) || !fs.existsSync(paths.key)) {
    return { exists: false, certPath: paths.cert, keyPath: paths.key };
  }
  try {
    return describe(paths.cert, paths.key);
  } catch (error) {
    return { exists: false, error: error.message, certPath: paths.cert, keyPath: paths.key };
  }
}

export function certificateMaterial(dir) {
  const paths = certificatePaths(dir);
  return {
    cert: fs.readFileSync(paths.cert, 'utf8'),
    key: fs.readFileSync(paths.key, 'utf8'),
  };
}

/** Validate and install a user-supplied PEM certificate + private key. */
export function importCertificate(dir, certSource, keySource) {
  const certPem = fs.readFileSync(certSource, 'utf8');
  const keyPem = fs.readFileSync(keySource, 'utf8');
  const x509 = new crypto.X509Certificate(certPem);
  const key = crypto.createPrivateKey(keyPem);
  if (typeof x509.checkPrivateKey === 'function' && !x509.checkPrivateKey(key)) {
    throw new Error('The private key does not match the certificate.');
  }
  fs.mkdirSync(dir, { recursive: true });
  const paths = certificatePaths(dir);
  fs.writeFileSync(paths.cert, certPem, { mode: 0o644 });
  fs.writeFileSync(paths.key, keyPem, { mode: 0o600 });
  return describe(paths.cert, paths.key);
}

export function exportCertificate(dir, destination) {
  const paths = certificatePaths(dir);
  fs.copyFileSync(paths.cert, destination);
  return destination;
}
