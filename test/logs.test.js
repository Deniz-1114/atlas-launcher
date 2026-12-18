import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UrlCollector,
  classifyUrl,
  extractUrls,
  parseLogLine,
  scopeOf,
  stripAnsi,
  trimUrl,
  urlKey,
} from '../shared/logs.js';

const LOG = [
  '2026/12/18 21:31:04 ================================================================',
  '2026/12/18 21:31:04 Atlas Server v1.2.1 started on http://127.0.0.1:8085',
  '2026/12/18 21:31:04 Web UI (Local):       http://127.0.0.1:8085/',
  '2026/12/18 21:31:04 Web UI (LAN/Tablet):  http://192.168.1.24:8085/',
  '2026/12/18 21:31:04 WebDAV Root (LAN):    http://192.168.1.24:8085/dav/',
  '2026/12/18 21:31:04 VLC M3U Playlist:     http://192.168.1.24:8085/playlist.m3u',
  '2026/12/18 21:31:04 Live TV M3U Playlist: http://192.168.1.24:8085/live.m3u',
  '2026/12/18 21:31:04 Local Media Playlist: http://192.168.1.24:8085/media.m3u',
  '2026/12/18 21:31:04 Internet Radio M3U:   http://192.168.1.24:8085/radio.m3u',
  '2026/12/18 21:31:04 XMLTV EPG Guide:      http://192.168.1.24:8085/guide.xml.gz',
  '2026/12/18 21:31:04 Registered Providers: 13',
  '2026/12/18 21:31:04 Live TV Channels:     487 (base: 460, +18 extra, +9 backup mirrors)',
  '2026/12/18 21:31:04 ================================================================',
];

test('parses the default Go log prefix and level tags', () => {
  const line = parseLogLine('2026/12/18 21:31:04 [WARN] Update check failed');
  assert.equal(line.timestamp, '2026/12/18 21:31:04');
  assert.equal(line.text, '[WARN] Update check failed');
  assert.equal(line.level, 'warn');
  assert.equal(parseLogLine('2026/12/18 21:31:04 [ERR] boom').level, 'error');
  assert.equal(parseLogLine('2026/12/18 21:31:04 [REQ] GET / -> 200').level, 'info');
});

test('strips ansi escapes before parsing', () => {
  const line = parseLogLine('\u001b[31m2026/12/18 21:31:04 [ERR] bad\u001b[0m');
  assert.equal(stripAnsi('\u001b[31mx\u001b[0m'), 'x');
  assert.equal(line.level, 'error');
  assert.ok(!line.raw.includes('\u001b'));
});

test('trims punctuation but keeps the root slash', () => {
  assert.equal(trimUrl('http://192.168.1.24:8085/'), 'http://192.168.1.24:8085/');
  assert.equal(trimUrl('http://host:8085/dav/).'), 'http://host:8085/dav/');
  assert.equal(trimUrl('"http://host:8085/playlist.m3u",'), 'http://host:8085/playlist.m3u');
});

test('classifies every endpoint the server prints', () => {
  const cases = {
    'http://127.0.0.1:8085/': 'web',
    'http://127.0.0.1:8085/dav/': 'webdav',
    'http://127.0.0.1:8085/dav/canli_tv/': 'webdav-live',
    'http://127.0.0.1:8085/playlist.m3u': 'playlist',
    'http://127.0.0.1:8085/live.m3u': 'live',
    'http://127.0.0.1:8085/media.m3u': 'media',
    'http://127.0.0.1:8085/radio.m3u': 'radio',
    'http://127.0.0.1:8085/guide.xml.gz': 'epg',
    'http://127.0.0.1:8085/health': 'health',
    'http://127.0.0.1:8085/manifest.json': 'stremio',
    'https://example.com/somewhere': 'other',
  };
  for (const [url, expected] of Object.entries(cases)) {
    assert.equal(classifyUrl(url), expected, url);
  }
});

test('labels local, LAN and remote addresses', () => {
  assert.equal(scopeOf('http://127.0.0.1:8085/'), 'local');
  assert.equal(scopeOf('http://localhost:8085/'), 'local');
  assert.equal(scopeOf('http://192.168.1.24:8085/'), 'lan');
  assert.equal(scopeOf('http://10.0.0.5:8085/'), 'lan');
  assert.equal(scopeOf('http://172.16.4.2:8085/'), 'lan');
  assert.equal(scopeOf('https://example.com/'), 'remote');
});

test('extracts labelled URLs from the real startup banner', () => {
  const found = extractUrls(LOG[3]);
  assert.equal(found.length, 1);
  assert.equal(found[0].url, 'http://192.168.1.24:8085/');
  assert.equal(found[0].label, 'Web UI');
  assert.equal(found[0].scope, 'lan');
  assert.equal(found[0].category, 'web');

  const playlist = extractUrls(LOG[5])[0];
  assert.equal(playlist.label, 'VLC playlist');
  assert.equal(playlist.category, 'playlist');
});

test('collector de-duplicates the banner and prefers named/health labels', () => {
  const collector = new UrlCollector();
  for (const line of LOG) collector.ingestLine(line);
  const urls = collector.list();

  assert.equal(urls.length, 8, 'eight unique endpoints from the banner');
  const local = urls.find((entry) => entry.url === 'http://127.0.0.1:8085/');
  assert.equal(local.label, 'Web UI');
  assert.equal(local.scope, 'local');
  assert.equal(local.source, 'logs');

  const lan = urls.find((entry) => entry.url === 'http://192.168.1.24:8085/');
  assert.equal(lan.scope, 'lan');

  collector.ingestHealth({
    web_ui_url: 'http://192.168.1.24:8085/',
    webdav_url: 'http://192.168.1.24:8085/dav/',
    live_playlist_url: 'http://192.168.1.24:8085/live.m3u',
    epg_url: 'http://192.168.1.24:8085/guide.xml.gz',
    health_url: 'http://192.168.1.24:8085/health',
    providers: [{ name: 'Netflix', dav: 'http://192.168.1.24:8085/dav/Netflix/' }],
  });

  const upgraded = collector.list();
  assert.equal(upgraded.find((e) => e.url === 'http://192.168.1.24:8085/').source, 'health');
  assert.ok(upgraded.some((e) => e.label === 'Netflix'));
  assert.ok(upgraded.every((entry) => entry.id === urlKey(entry.url)));
});

test('URL identity ignores trailing slashes and host casing', () => {
  assert.equal(urlKey('http://HOST:8085/dav/'), urlKey('http://host:8085/dav'));
  assert.notEqual(urlKey('http://host:8085/live.m3u'), urlKey('http://host:8085/media.m3u'));
});
