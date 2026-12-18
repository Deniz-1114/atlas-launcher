/** GitHub release resolution for Atlas Server and the launcher itself. */

export const SERVER_REPO = 'Deniz-1114/atlas-server';
export const LAUNCHER_REPO = 'Deniz-1114/atlas-launcher';

const GOOS = { win32: 'windows', darwin: 'darwin', linux: 'linux' };
const GOARCH = { x64: 'amd64', arm64: 'arm64', ia32: '386' };

const USER_AGENT = 'Atlas-Launcher (https://github.com/Deniz-1114/atlas-launcher)';

export class ReleaseError extends Error {
  constructor(message, { code = 'release_error', cause } = {}) {
    super(message);
    this.name = 'ReleaseError';
    this.code = code;
    this.cause = cause;
  }
}

export function goos(platform) {
  return GOOS[platform] || platform;
}

export function goarch(arch) {
  return GOARCH[arch] || arch;
}

/** atlas-server-windows-amd64.exe etc., exactly as the server workflow names it. */
export function expectedAssetName(platform, arch) {
  const os = goos(platform);
  const cpu = goarch(arch);
  return `atlas-server-${os}-${cpu}${os === 'windows' ? '.exe' : ''}`;
}

/** Pick the asset for this machine out of a GitHub release payload. */
export function pickAsset(release, platform, arch) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const wanted = expectedAssetName(platform, arch);
  const exact = assets.find((asset) => asset.name === wanted);
  if (exact) return exact;

  // Tolerate future naming such as atlas-server_1.2.3_windows_amd64.exe.
  const os = goos(platform);
  const cpu = goarch(arch);
  const loose = assets.find(
    (asset) =>
      asset.name.startsWith('atlas-server') &&
      asset.name.includes(os) &&
      asset.name.includes(cpu) &&
      (os !== 'windows' || asset.name.endsWith('.exe')),
  );
  return loose || null;
}

/** Parse `sha256sum` output into a filename → digest map. */
export function parseChecksums(text) {
  const sums = new Map();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (!match) continue;
    const [, digest, name] = match;
    const clean = name.trim().replace(/^\.?\//, '').split('/').pop();
    if (clean) sums.set(clean, digest.toLowerCase());
  }
  return sums;
}

export function checksumAsset(release) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  return assets.find((asset) => /^sha256sums?(\.txt)?$/i.test(asset.name)) || null;
}

/** Compare dotted versions (v1.2.3, 1.2.3-beta.1). Positive when a > b. */
export function compareVersions(a, b) {
  const parse = (value) =>
    String(value ?? '')
      .trim()
      .replace(/^v/i, '')
      .split('+')[0]
      .split('-');
  const [aCore, aPre] = parse(a);
  const [bCore, bPre] = parse(b);
  const aParts = aCore.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const bParts = bCore.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(aParts.length, bParts.length);

  for (let i = 0; i < length; i += 1) {
    const left = aParts[i] || 0;
    const right = bParts[i] || 0;
    if (left !== right) return left - right;
  }

  if (aPre && bPre) return aPre.join('.').localeCompare(bPre.join('.'));
  if (aPre) return -1;
  if (bPre) return 1;
  return 0;
}

export function isNewer(candidate, current) {
  return compareVersions(candidate, current) > 0;
}

async function fetchJson(url, { fetchImpl = fetch, token, timeout = 15_000 } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': USER_AGENT,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeout) });
  } catch (error) {
    throw new ReleaseError('Could not reach GitHub. Check your connection and try again.', {
      code: 'network',
      cause: error,
    });
  }

  if (response.status === 404) {
    throw new ReleaseError('No published release was found on GitHub yet.', { code: 'not_found' });
  }
  if (response.status === 403 || response.status === 429) {
    throw new ReleaseError('GitHub is rate limiting release checks. Try again in a few minutes.', {
      code: 'rate_limited',
    });
  }
  if (!response.ok) {
    throw new ReleaseError(`GitHub returned ${response.status} while looking up the release.`, {
      code: 'http',
    });
  }

  try {
    return await response.json();
  } catch (error) {
    throw new ReleaseError('GitHub returned a release response that could not be read.', {
      code: 'bad_json',
      cause: error,
    });
  }
}

/** Latest stable release for a repository. */
export async function fetchLatestRelease({ repo = SERVER_REPO, fetchImpl = fetch, token } = {}) {
  return fetchJson(`https://api.github.com/repos/${repo}/releases/latest`, {
    fetchImpl,
    token,
  });
}

/** Everything needed to download and verify the server binary for this machine. */
export async function resolveServerDownload({ platform, arch, fetchImpl = fetch, token } = {}) {
  const release = await fetchLatestRelease({ fetchImpl, token });
  const asset = pickAsset(release, platform, arch);
  if (!asset) {
    const available = (release.assets || []).map((item) => item.name).join(', ');
    throw new ReleaseError(
      `Release ${release.tag_name} has no build for ${goos(platform)} ${goarch(arch)}.` +
        (available ? ` Available assets: ${available}` : ''),
      { code: 'no_asset' },
    );
  }

  // GitHub publishes `digest: "sha256:…"` on release assets. Prefer it: it
  // needs no extra request, and works even when the CDN redirect is blocked.
  const inlineDigest = String(asset.digest || '')
    .replace(/^sha256:/i, '')
    .toLowerCase();
  const sumsAsset = checksumAsset(release);
  let checksum = /^[a-f0-9]{64}$/.test(inlineDigest) ? inlineDigest : null;
  if (!checksum && sumsAsset?.browser_download_url) {
    try {
      const response = await fetchImpl(sumsAsset.browser_download_url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) {
        checksum = parseChecksums(await response.text()).get(asset.name) || null;
      }
    } catch {
      // A missing checksum is not fatal: the download still installs, and the
      // UI reports that verification was skipped.
    }
  }

  return {
    tag: release.tag_name,
    version: String(release.tag_name || '').replace(/^v/i, ''),
    name: release.name || release.tag_name,
    notes: release.body || '',
    publishedAt: release.published_at,
    releaseUrl: release.html_url,
    asset: {
      name: asset.name,
      url: asset.browser_download_url,
      size: asset.size,
      contentType: asset.content_type,
    },
    checksum,
    checksumsUrl: sumsAsset?.browser_download_url || null,
  };
}

/** Launcher self-update metadata, used to point users at the Releases page. */
export async function resolveLauncherUpdate({ currentVersion, fetchImpl = fetch } = {}) {
  const release = await fetchLatestRelease({ repo: LAUNCHER_REPO, fetchImpl });
  const latest = release.tag_name || release.name;
  if (!latest || !isNewer(latest, currentVersion)) return null;

  const assets = release.assets || [];
  const platform = process.platform;
  const wanted =
    platform === 'win32'
      ? /\.exe$/i
      : platform === 'darwin'
        ? /\.(dmg|zip)$/i
        : /\.(appimage|deb)$/i;
  const asset = assets.find((item) => wanted.test(item.name)) || null;

  return {
    version: String(latest).replace(/^v/i, ''),
    tag: latest,
    url: asset?.browser_download_url || release.html_url,
    releaseUrl: release.html_url,
    notes: release.body || '',
  };
}
