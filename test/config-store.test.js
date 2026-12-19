import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConfigStore, DEFAULT_SETTINGS, normalizeSettings } from '../electron/lib/config-store.js';
import { resolvePaths } from '../electron/lib/paths.js';
import { tokenizeArgs } from '../electron/lib/server-manager.js';

test('normalizes invalid settings back to safe defaults', () => {
  const settings = normalizeSettings(
    {
      port: 'not-a-port',
      host: 'the-internet',
      publicUrl: 'ftp://nope',
      dataDir: '   ',
      autoLaunch: 'yes',
      extraArgs: '--flag\n--other',
    },
    { defaultDataDir: '/home/user/Atlas' },
  );
  assert.equal(settings.port, DEFAULT_SETTINGS.port);
  assert.equal(settings.host, '127.0.0.1');
  assert.equal(settings.publicUrl, '');
  assert.equal(settings.dataDir, '/home/user/Atlas');
  assert.equal(settings.autoLaunch, false);
  assert.equal(settings.extraArgs, '--flag --other');
});

test('keeps valid runtime settings and normalizes the public URL', () => {
  const settings = normalizeSettings({
    port: 9090,
    host: '0.0.0.0',
    publicUrl: 'http://192.168.1.24:9090/',
    multiUser: true,
    dataDir: 'D:\\Atlas',
  });
  assert.equal(settings.port, 9090);
  assert.equal(settings.host, '0.0.0.0');
  assert.equal(settings.publicUrl, 'http://192.168.1.24:9090');
  assert.equal(settings.multiUser, true);
});

test('persists settings atomically and repairs corrupt config files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-config-'));
  const file = path.join(dir, 'config.json');
  const store = new ConfigStore(file, { defaultDataDir: '/tmp/Atlas' });
  store.load();
  store.patch({ port: 8123, setupCompleted: true });
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).port, 8123);

  const reloaded = new ConfigStore(file, { defaultDataDir: '/tmp/Atlas' });
  assert.equal(reloaded.load().port, 8123);
  assert.equal(reloaded.get().setupCompleted, true);

  fs.writeFileSync(file, '{not json');
  const broken = new ConfigStore(file, { defaultDataDir: '/tmp/Atlas' });
  assert.equal(broken.load().port, DEFAULT_SETTINGS.port);
  const backups = fs.readdirSync(dir).filter((name) => name.includes('.corrupt-'));
  assert.equal(backups.length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('resolves launcher-owned paths under userData', () => {
  const paths = resolvePaths({ userData: '/tmp/app', home: '/home/deniz' });
  assert.equal(paths.binDir, path.join('/tmp/app', 'bin'));
  assert.equal(paths.logsDir, path.join('/tmp/app', 'logs'));
  assert.equal(paths.defaultDataDir, path.join('/home/deniz', 'Atlas'));
});

test('tokenizes extra server flags with quotes', () => {
  assert.deepEqual(tokenizeArgs('--flag one --path "C:\\Program Files\\Atlas"'), [
    '--flag',
    'one',
    '--path',
    'C:\\Program Files\\Atlas',
  ]);
  assert.deepEqual(tokenizeArgs("--name 'two words'"), ['--name', 'two words']);
  assert.deepEqual(tokenizeArgs('   '), []);
});

test('normalizes security, appearance and recovery settings', () => {
  const settings = normalizeSettings({
    themeMode: 'neon',
    accent: 'magenta',
    language: 'de',
    radioCountry: 'bg',
    allowlist: '192.168.1.0/24, 10.0.0.5',
    authUsername: '  bad user  ',
    mdnsName: '  ',
    autoRestartServer: 'yes',
    batteryGuard: false,
  });
  assert.equal(settings.themeMode, 'dark');
  assert.equal(settings.accent, 'coral');
  assert.equal(settings.language, 'en');
  assert.equal(settings.radioCountry, 'BG');
  assert.equal(settings.allowlist, '192.168.1.0/24, 10.0.0.5');
  assert.ok(settings.authUsername.length <= 64);
  assert.equal(settings.mdnsName, 'Atlas Server');
  assert.equal(settings.autoRestartServer, true);
  assert.equal(settings.batteryGuard, false);
  assert.equal(settings.totalStarts, 0);
  assert.equal(settings.crashRecoveryCount, 0);
});
