import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * Stream a release asset to disk with progress, then optionally verify its
 * SHA-256. The file only appears at `destination` once it is complete.
 */
export async function downloadAsset(url, destination, options = {}) {
  const {
    onProgress = () => {},
    expectedSha256 = null,
    fetchImpl = fetch,
    maxBytes = 512 * 1024 * 1024,
  } = options;

  await mkdir(path.dirname(destination), { recursive: true });
  const tempPath = `${destination}.part`;

  let response;
  try {
    response = await fetchImpl(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Atlas-Launcher' },
      signal: AbortSignal.timeout(10 * 60_000),
    });
  } catch (error) {
    throw new Error(`Download failed: ${error.message || error}`);
  }

  if (!response.ok || !response.body) {
    throw new Error(`Download failed with HTTP ${response.status}.`);
  }

  const total = Number(response.headers.get('content-length')) || 0;
  if (total > maxBytes) {
    throw new Error('The release asset is larger than expected; refusing to download it.');
  }

  const hash = createHash('sha256');
  let received = 0;
  const startedAt = Date.now();
  let lastEmit = 0;

  const meter = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      hash.update(chunk);
      const now = Date.now();
      if (now - lastEmit > 120 || received === total) {
        lastEmit = now;
        const elapsed = Math.max(1, now - startedAt) / 1000;
        onProgress({
          received,
          total,
          percent: total ? Math.min(100, (received / total) * 100) : null,
          bytesPerSecond: received / elapsed,
        });
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(
      Readable.fromWeb(response.body),
      meter,
      createWriteStream(tempPath, { mode: 0o755 }),
    );

    const digest = hash.digest('hex');
    if (expectedSha256 && digest !== expectedSha256.toLowerCase()) {
      throw new Error(
        'The downloaded file did not match the SHA-256 sum published with the release.',
      );
    }

    await rename(tempPath, destination);
    const info = await stat(destination);
    onProgress({ received: info.size, total: info.size || total, percent: 100, bytesPerSecond: 0 });

    return { path: destination, bytes: info.size, sha256: digest, verified: Boolean(expectedSha256) };
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
}
