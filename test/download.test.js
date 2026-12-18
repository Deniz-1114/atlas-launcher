import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { downloadAsset } from '../electron/lib/download.js';

const PAYLOAD = Buffer.from('atlas-server test payload\n'.repeat(4000));

function serve(body) {
  return new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      if (request.url === '/missing') {
        response.writeHead(404);
        response.end('nope');
        return;
      }
      response.writeHead(200, {
        'Content-Length': body.length,
        'Content-Type': 'application/octet-stream',
      });
      response.end(body);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

test('downloads, reports progress and verifies SHA-256', async () => {
  const { server, port } = await serve(PAYLOAD);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-download-'));
  const target = path.join(dir, 'nested', 'server.exe');
  const progress = [];
  try {
    const digest = crypto.createHash('sha256').update(PAYLOAD).digest('hex');
    const result = await downloadAsset(`http://127.0.0.1:${port}/asset`, target, {
      expectedSha256: digest,
      onProgress: (event) => progress.push(event),
    });
    assert.equal(result.verified, true);
    assert.equal(result.sha256, digest);
    assert.equal(fs.readFileSync(target).length, PAYLOAD.length);
    assert.equal(fs.existsSync(`${target}.part`), false);
    assert.ok(progress.length > 0);
    assert.equal(progress.at(-1).percent, 100);
  } finally {
    server.closeAllConnections?.();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects a mismatched checksum and removes the partial file', async () => {
  const { server, port } = await serve(PAYLOAD);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-download-'));
  const target = path.join(dir, 'server.exe');
  try {
    await assert.rejects(
      downloadAsset(`http://127.0.0.1:${port}/asset`, target, {
        expectedSha256: 'f'.repeat(64),
      }),
      /SHA-256/,
    );
    assert.equal(fs.existsSync(target), false);
    assert.equal(fs.existsSync(`${target}.part`), false);
  } finally {
    server.closeAllConnections?.();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('surfaces HTTP errors', async () => {
  const { server, port } = await serve(PAYLOAD);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-download-'));
  try {
    await assert.rejects(
      downloadAsset(`http://127.0.0.1:${port}/missing`, path.join(dir, 'server.exe')),
      /HTTP 404/,
    );
  } finally {
    server.closeAllConnections?.();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
