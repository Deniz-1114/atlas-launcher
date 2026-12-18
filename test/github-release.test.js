import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ReleaseError,
  checksumAsset,
  compareVersions,
  expectedAssetName,
  fetchLatestRelease,
  goarch,
  goos,
  isNewer,
  parseChecksums,
  pickAsset,
  resolveLauncherUpdate,
  resolveServerDownload,
} from '../shared/github-release.js';

const release = {
  tag_name: 'v0.1.12',
  name: 'v0.1.12',
  body: 'notes',
  published_at: '2026-12-17T20:50:20Z',
  html_url: 'https://github.com/Deniz-1114/atlas-server/releases/tag/v0.1.12',
  assets: [
    { name: 'atlas-server-windows-amd64.exe', browser_download_url: 'https://example.test/server.exe', size: 15501312, content_type: 'application/x-msdos-program' },
    { name: 'atlas-server-linux-amd64', browser_download_url: 'https://example.test/server-linux', size: 15327394 },
    { name: 'atlas-server-darwin-arm64', browser_download_url: 'https://example.test/server-mac', size: 14551730 },
    { name: 'SHA256SUMS', browser_download_url: 'https://example.test/SHA256SUMS', size: 639 },
    { name: 'anthologycore.aar', browser_download_url: 'https://example.test/app.aar', size: 9 },
  ],
};

test('maps Electron platforms onto Go build names', () => {
  assert.equal(goos('win32'), 'windows');
  assert.equal(goos('darwin'), 'darwin');
  assert.equal(goarch('x64'), 'amd64');
  assert.equal(expectedAssetName('win32', 'x64'), 'atlas-server-windows-amd64.exe');
  assert.equal(expectedAssetName('linux', 'arm64'), 'atlas-server-linux-arm64');
});

test('picks the exact platform asset and warns when none exists', () => {
  assert.equal(pickAsset(release, 'win32', 'x64').name, 'atlas-server-windows-amd64.exe');
  assert.equal(pickAsset(release, 'darwin', 'arm64').name, 'atlas-server-darwin-arm64');
  assert.equal(pickAsset(release, 'linux', 'x64').name, 'atlas-server-linux-amd64');
  assert.equal(pickAsset(release, 'linux', 'arm64'), null);
});

test('parses sha256sum output including binary markers', () => {
  const sums = parseChecksums(
    'a'.repeat(64) + '  atlas-server-windows-amd64.exe\n' +
      'b'.repeat(64) + ' *dist/atlas-server-linux-amd64\n' +
      'junk line\n',
  );
  assert.equal(sums.get('atlas-server-windows-amd64.exe'), 'a'.repeat(64));
  assert.equal(sums.get('atlas-server-linux-amd64'), 'b'.repeat(64));
  assert.equal(sums.size, 2);
  assert.equal(checksumAsset(release).name, 'SHA256SUMS');
});

test('compares release tags', () => {
  assert.ok(isNewer('v0.1.12', '0.1.11'));
  assert.ok(!isNewer('v0.1.12', '0.1.12'));
  assert.ok(isNewer('1.0.0', '1.0.0-beta.2'));
  assert.ok(!isNewer('1.0.0-beta.2', '1.0.0'));
  assert.equal(compareVersions('v2.0', '2.0.0'), 0);
});

function response(body, { status = 200, ok = status >= 200 && status < 300 } = {}) {
  return {
    status,
    ok,
    json: async () => body,
    text: async () => body,
  };
}

test('resolves a verified download for this platform', async () => {
  const requested = [];
  const fakeFetch = async (url) => {
    requested.push(url);
    if (url.endsWith('/releases/latest')) return response(release);
    if (url.endsWith('SHA256SUMS')) {
      return response(`${'c'.repeat(64)}  atlas-server-windows-amd64.exe\n`);
    }
    throw new Error(`unexpected ${url}`);
  };

  const resolved = await resolveServerDownload({ platform: 'win32', arch: 'x64', fetchImpl: fakeFetch });
  assert.equal(resolved.tag, 'v0.1.12');
  assert.equal(resolved.asset.name, 'atlas-server-windows-amd64.exe');
  assert.equal(resolved.checksum, 'c'.repeat(64));
  assert.equal(resolved.releaseUrl, release.html_url);
  assert.ok(requested.some((url) => url.endsWith('SHA256SUMS')));
});

test('prefers the sha256 digest published on the release asset', async () => {
  const digest = 'd'.repeat(64);
  const withDigest = {
    ...release,
    assets: release.assets.map((asset) =>
      asset.name === 'atlas-server-windows-amd64.exe'
        ? { ...asset, digest: `sha256:${digest.toUpperCase()}` }
        : asset,
    ),
  };
  const requested = [];
  const resolved = await resolveServerDownload({
    platform: 'win32',
    arch: 'x64',
    fetchImpl: async (url) => {
      requested.push(url);
      if (url.endsWith('/releases/latest')) return response(withDigest);
      throw new Error(`unexpected ${url}`);
    },
  });
  assert.equal(resolved.checksum, digest);
  assert.equal(requested.length, 1);
});

test('ignores non-sha256 digests and falls back to SHA256SUMS', async () => {
  const withDigest = {
    ...release,
    assets: release.assets.map((asset) =>
      asset.name === 'atlas-server-windows-amd64.exe'
        ? { ...asset, digest: 'sha512:deadbeef' }
        : asset,
    ),
  };
  const requested = [];
  const resolved = await resolveServerDownload({
    platform: 'win32',
    arch: 'x64',
    fetchImpl: async (url) => {
      requested.push(url);
      if (url.endsWith('/releases/latest')) return response(withDigest);
      if (url.endsWith('SHA256SUMS')) {
        return response(`${'c'.repeat(64)}  atlas-server-windows-amd64.exe\n`);
      }
      throw new Error(`unexpected ${url}`);
    },
  });
  assert.equal(resolved.checksum, 'c'.repeat(64));
  assert.ok(requested.some((url) => url.endsWith('SHA256SUMS')));
});

test('surfaces a clear error when the release lacks this platform', async () => {
  await assert.rejects(
    resolveServerDownload({
      platform: 'linux',
      arch: 'arm64',
      fetchImpl: async () => response(release),
    }),
    (error) => error instanceof ReleaseError && error.code === 'no_asset',
  );
});

test('handles GitHub API failures gracefully', async () => {
  await assert.rejects(
    fetchLatestRelease({ fetchImpl: async () => response({}, { status: 404 }) }),
    (error) => error.code === 'not_found',
  );
  await assert.rejects(
    fetchLatestRelease({ fetchImpl: async () => response({}, { status: 403 }) }),
    (error) => error.code === 'rate_limited',
  );
});

test('finds launcher installer updates only when newer', async () => {
  const launcherRelease = {
    tag_name: 'v1.2.0',
    html_url: 'https://example.test/release',
    body: 'new launcher',
    assets: [
      { name: 'Atlas-Launcher-Setup-1.2.0.exe', browser_download_url: 'https://example.test/setup.exe' },
    ],
  };
  const update = await resolveLauncherUpdate({
    currentVersion: '1.0.0',
    fetchImpl: async () => response(launcherRelease),
  });
  assert.equal(update.version, '1.2.0');
  assert.ok(update.url);
  assert.equal(update.releaseUrl, 'https://example.test/release');

  const none = await resolveLauncherUpdate({
    currentVersion: '1.2.0',
    fetchImpl: async () => response(launcherRelease),
  });
  assert.equal(none, null);
});
