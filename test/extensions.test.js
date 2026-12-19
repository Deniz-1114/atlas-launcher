import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ExtensionError,
  ExtensionManager,
  currentArch,
  currentOs,
  loopbackHealthUrl,
  parseHelperJson,
  platformKey,
  safeExtensionId,
} from '../electron/lib/extensions.js';

test('extension helper JSON and loopback rules are strict', () => {
  assert.deepEqual(parseHelperJson('warning\n{"ok":true,"value":1}\n'), { ok: true, value: 1 });
  assert.equal(parseHelperJson('not json'), null);
  assert.equal(loopbackHealthUrl('http://127.0.0.1:8086/api/p/health').port, '8086');
  assert.equal(loopbackHealthUrl('http://localhost:8086/health').hostname, 'localhost');
  assert.throws(() => loopbackHealthUrl('http://192.168.1.5:8086/health'), /loopback/i);
  assert.throws(() => loopbackHealthUrl('https://127.0.0.1:8086/health'), /loopback HTTP/i);
  assert.equal(safeExtensionId('tubehaus'), 'tubehaus');
  assert.throws(() => safeExtensionId('../escape'), /identifier/i);
  assert.equal(platformKey('windows', 'x64'), 'windows-x64');
});

test('catalog entries verify manifest bytes and expose installed state', () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ext-test-'));
  const manager = new ExtensionManager({ userData });
  try {
    fs.mkdirSync(path.join(manager.sourceRoot, 'tools', 'atlas_ext'), { recursive: true });
    fs.mkdirSync(path.join(manager.sourceRoot, 'schema'), { recursive: true });
    fs.writeFileSync(path.join(manager.sourceRoot, 'tools', 'atlas_ext', '__main__.py'), '');
    fs.writeFileSync(path.join(manager.sourceRoot, 'schema', 'catalog.v1.schema.json'), '{}');
    const manifest = {
      schemaVersion: '1.2.0',
      id: 'demo',
      name: 'Demo Extension',
      version: '1.0.0',
      description: 'A deterministic fixture.',
      license: 'MIT',
      status: 'installable',
      platforms: [{ os: currentOs(), architecture: currentArch(), support: 'unverified', verification: 'not-run', evidence: ['https://example.com/evidence'] }],
      actions: {
        install: { enabled: true },
        start: { enabled: true, processes: [{ id: 'demo', enabled: true }] },
        healthCheck: { enabled: true, url: 'http://127.0.0.1:8086/health' },
      },
      security: { trustReview: { status: 'proposed', reviewers: [] } },
    };
    const manifestText = JSON.stringify(manifest, null, 2);
    const manifestSha256 = crypto.createHash('sha256').update(manifestText).digest('hex');
    fs.writeFileSync(path.join(manager.sourceRoot, 'demo.manifest.json'), manifestText);
    fs.writeFileSync(path.join(manager.sourceRoot, 'catalog.json'), JSON.stringify({
      schemaVersion: '1.0.0',
      catalogVersion: 1,
      extensions: [{
        id: 'demo',
        name: 'Demo Extension',
        version: '1.0.0',
        description: 'A deterministic fixture.',
        manifest: 'demo.manifest.json',
        manifestSha256,
        status: 'installable',
        platforms: manifest.platforms,
      }],
    }));
    const entries = manager.catalogEntries();
    assert.equal(entries.length, 1);
    assert.equal(entries[0].integrity, true);
    assert.equal(entries[0].targetSupported, true);
    assert.equal(entries[0].targetVerified, false);
    assert.equal(entries[0].installed, null);
    assert.equal(entries[0].webUrl, 'http://127.0.0.1:8086');

    fs.writeFileSync(path.join(manager.sourceRoot, 'demo.manifest.json'), manifestText.replace('Demo Extension', 'Tampered'));
    const tampered = manager.catalogEntries()[0];
    assert.equal(tampered.integrity, false);
    assert.match(tampered.error, /hash/i);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('extension roots are contained and receipts are read from the program root', () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ext-roots-'));
  const manager = new ExtensionManager({ userData });
  try {
    const roots = manager.rootsFor('demo');
    assert.equal(roots.program, path.join(userData, 'extensions', 'roots', 'demo', 'program'));
    fs.mkdirSync(roots.program, { recursive: true });
    fs.writeFileSync(path.join(roots.program, 'atlas-extension-receipt.json'), JSON.stringify({
      format: 'atlas-extension-receipt-v1',
      id: 'demo',
      version: '1.0.0',
      installationMode: 'unverified-owner-opt-in',
    }));
    const receipt = manager.readReceipt('demo');
    assert.equal(receipt.version, '1.0.0');
    assert.equal(receipt.installationMode, 'unverified-owner-opt-in');
    assert.equal(manager.readReceipt('missing'), null);
    assert.throws(() => manager.rootsFor('../escape'), /identifier/i);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
