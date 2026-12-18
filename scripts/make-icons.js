/**
 * Generate the launcher icon (PNG + Windows ICO) from one vector source.
 * Run with: npm run icons
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.join(import.meta.dirname, '..');
const buildDir = path.join(root, 'build');

const svg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="128" y1="64" x2="896" y2="960" gradientUnits="userSpaceOnUse">
      <stop stop-color="#0d1c29"/>
      <stop offset="0.55" stop-color="#08121c"/>
      <stop offset="1" stop-color="#050a10"/>
    </linearGradient>
    <linearGradient id="mark" x1="250" y1="208" x2="790" y2="816" gradientUnits="userSpaceOnUse">
      <stop stop-color="#6cf8c9"/>
      <stop offset="0.5" stop-color="#3ee8ad"/>
      <stop offset="1" stop-color="#38bdf8"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop stop-color="#3ee8ad" stop-opacity="0.28"/>
      <stop offset="0.55" stop-color="#38bdf8" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="1024" y2="1024" gradientUnits="userSpaceOnUse">
      <stop stop-color="#9db4c9" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#9db4c9" stop-opacity="0.08"/>
    </linearGradient>
  </defs>

  <rect x="24" y="24" width="976" height="976" rx="232" fill="url(#bg)"/>
  <rect x="24.5" y="24.5" width="975" height="975" rx="231.5" fill="none" stroke="url(#edge)" stroke-width="1.5"/>
  <circle cx="512" cy="520" r="400" fill="url(#glow)"/>

  <g fill="none" stroke="url(#mark)" stroke-linecap="round" stroke-linejoin="round">
    <path d="M512 196 790 357v310L512 828 234 667V357L512 196Z" stroke-width="34"/>
    <circle cx="512" cy="512" r="152" stroke-width="26"/>
    <path d="M360 512h304M512 360c82 86 82 218 0 304M512 360c-82 86-82 218 0 304" stroke-width="19" opacity="0.8"/>
  </g>

  <circle cx="794" cy="266" r="54" fill="#3ee8ad"/>
  <circle cx="794" cy="266" r="88" fill="none" stroke="#3ee8ad" stroke-opacity="0.28" stroke-width="3"/>
</svg>`;

async function main() {
  await fs.mkdir(buildDir, { recursive: true });
  const source = Buffer.from(svg);

  await sharp(source).resize(1024, 1024).png().toFile(path.join(buildDir, 'icon.png'));
  await sharp(source).resize(512, 512).png().toFile(path.join(buildDir, 'icon-512.png'));
  await sharp(source).resize(32, 32).png().toFile(path.join(buildDir, 'tray.png'));

  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngs = await Promise.all(
    sizes.map((size) => sharp(source).resize(size, size).png().toBuffer()),
  );

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);

  const directory = Buffer.alloc(pngs.length * 16);
  let offset = 6 + directory.length;
  pngs.forEach((png, index) => {
    const size = sizes[index];
    const entry = index * 16;
    directory.writeUInt8(size >= 256 ? 0 : size, entry);
    directory.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    directory.writeUInt8(0, entry + 2);
    directory.writeUInt8(0, entry + 3);
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });

  await fs.writeFile(path.join(buildDir, 'icon.ico'), Buffer.concat([header, directory, ...pngs]));
  console.log('Wrote build/icon.png, build/icon.ico and build/tray.png');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
