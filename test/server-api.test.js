import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { apiDownload, apiRequest, uploadMediaFile } from '../electron/lib/server-api.js';

test('server API client uses the /api prefix expected by atlas-server', async (t) => {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      requests.push({ url: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks) });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: true, path: req.url }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const port = server.address().port;
  const api = { apiAvailable: () => true, apiBase: () => `http://127.0.0.1:${port}` };

  const channels = await apiRequest(api, '/live/channels?include_hidden=1');
  assert.equal(channels.path, '/api/live/channels?include_hidden=1');

  const prefixed = await apiRequest(api, '/api/backup?download=1');
  assert.equal(prefixed.path, '/api/backup?download=1');
  assert.equal(requests.filter((entry) => entry.url === '/api/backup?download=1').length, 1);

  const backup = await apiDownload(api, '/backup?download=1');
  assert.match(backup.toString('utf8'), /"ok":true/);
  assert.ok(requests.some((entry) => entry.url === '/api/backup?download=1'));

  const health = await apiRequest(api, '/health');
  assert.equal(health.path, '/health');

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-api-'));
  const file = path.join(folder, 'Sample Track.mp3');
  fs.writeFileSync(file, 'FAKE-MP3');
  const uploaded = await uploadMediaFile(api, file);
  assert.equal(uploaded.path, '/api/media/upload');
  const upload = requests.find((entry) => entry.url === '/api/media/upload');
  assert.ok(upload);
  assert.equal(upload.method, 'POST');
  assert.equal(upload.headers['x-file-name'], encodeURIComponent('Sample Track.mp3'));
  assert.equal(upload.body.toString('utf8'), 'FAKE-MP3');
  fs.rmSync(folder, { recursive: true, force: true });
});
