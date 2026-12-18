import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { pathToFileURL } from 'node:url';
import { ConfigStore } from '../electron/lib/config-store.js';
import { ServerManager } from '../electron/lib/server-manager.js';
import { resolvePaths } from '../electron/lib/paths.js';

async function freePort() {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

test(
  'launches a server binary, harvests its banner and health, then stops it',
  { skip: process.platform === 'win32', timeout: 20_000 },
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-runner-'));
    const userData = path.join(dir, 'app');
    const dataDir = path.join(dir, 'data');
    const binDir = path.join(userData, 'bin');
    fs.mkdirSync(binDir, { recursive: true });

    const port = await freePort();
    const script = path.join(binDir, 'fake-atlas.mjs');
    fs.writeFileSync(
      script,
      `#!/usr/bin/env node
import http from 'node:http';
const port = Number(process.argv[process.argv.indexOf('--port') + 1]);
const health = {
  status: 'ok', version: '1.2.1', provider_count: 13, library_count: 42,
  live_channels_count: 487, radio_stations_count: 31,
  web_ui_url: \`http://192.168.1.50:\${port}/\`,
  webdav_url: \`http://192.168.1.50:\${port}/dav/\`,
  playlist_url: \`http://192.168.1.50:\${port}/playlist.m3u\`,
  live_playlist_url: \`http://192.168.1.50:\${port}/live.m3u\`,
  media_playlist_url: \`http://192.168.1.50:\${port}/media.m3u\`,
  radio_playlist_url: \`http://192.168.1.50:\${port}/radio.m3u\`,
  epg_url: \`http://192.168.1.50:\${port}/guide.xml.gz\`,
  lan: { primary_ip: '192.168.1.50', primary_url: \`http://192.168.1.50:\${port}\`, all_ips: ['192.168.1.50'] },
  providers: [{ id: 'netflix', name: 'Netflix', dav: \`http://192.168.1.50:\${port}/dav/Netflix/\` }],
};
console.log('================================================================');
console.log('Atlas Server v1.2.1 started on http://127.0.0.1:' + port);
console.log('Web UI (Local):       http://127.0.0.1:' + port + '/');
console.log('Web UI (LAN/Tablet):  http://192.168.1.50:' + port + '/');
console.log('WebDAV Root (LAN):    http://192.168.1.50:' + port + '/dav/');
console.log('VLC M3U Playlist:     http://192.168.1.50:' + port + '/playlist.m3u');
console.log('Live TV M3U Playlist: http://192.168.1.50:' + port + '/live.m3u');
console.log('XMLTV EPG Guide:      http://192.168.1.50:' + port + '/guide.xml.gz');
console.log('================================================================');
const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(health));
    return;
  }
  res.writeHead(404); res.end();
});
server.listen(port, '127.0.0.1');
const stop = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 200).unref(); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
setInterval(() => {}, 1000);
`,
    );
    fs.chmodSync(script, 0o755);
    fs.writeFileSync(
      path.join(binDir, 'server.json'),
      JSON.stringify({
        path: script,
        version: '0.1.12',
        tag: 'v0.1.12',
        asset: 'fake-atlas',
        verified: true,
      }),
    );

    const paths = resolvePaths({ userData, home: dir });
    const store = new ConfigStore(paths.configFile, { defaultDataDir: dataDir });
    store.load();
    store.patch({ dataDir, host: '127.0.0.1', port, setupCompleted: true });

    // Simulate being offline so the manager falls back to the installed build.
    const manager = new ServerManager({
      paths,
      configStore: store,
      appVersion: '1.0.0',
      resolveRelease: async () => {
        throw new Error('offline in tests');
      },
    });

    const events = [];
    manager.on('log', (entry) => events.push(entry.text));
    manager.on('ready', () => events.push('READY'));

    try {
      await manager.start();
      const deadline = Date.now() + 8000;
      while (!manager.state.ready && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      assert.equal(manager.state.status, 'running');
      assert.equal(manager.state.health.library_count, 42);
      assert.ok(manager.state.pid > 0);
      assert.ok(events.some((line) => line.includes('Web UI (LAN/Tablet)')));
      assert.ok(events.includes('READY'));

      const urls = manager.snapshot().urls;
      assert.ok(urls.some((entry) => entry.label === 'Web UI' && entry.scope === 'local'));
      assert.ok(urls.some((entry) => entry.label === 'WebDAV'));
      assert.ok(urls.some((entry) => entry.label === 'Netflix'));
      assert.ok(fs.existsSync(paths.serverLogFile));

      await manager.stop();
      assert.equal(manager.state.status, 'idle');
      assert.equal(manager.state.ready, false);
    } finally {
      await manager.shutdown();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
