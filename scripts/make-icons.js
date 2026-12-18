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
    <linearGradient id="bg" x1="180" y1="80" x2="844" y2="960" gradientUnits="userSpaceOnUse">
      <stop stop-color="#12203a"/>
      <stop offset="0.6" stop-color="#0a101d"/>
      <stop offset="1" stop-color="#070c16"/>
    </linearGradient>
    <linearGradient id="sun" x1="512" y1="300" x2="512" y2="660" gradientUnits="userSpaceOnUse">
      <stop stop-color="#ffd9b8"/>
      <stop offset="0.55" stop-color="#f59879"/>
      <stop offset="1" stop-color="#e36f52"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop stop-color="#f59879" stop-opacity="0.42"/>
      <stop offset="0.55" stop-color="#f59879" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#f59879" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="1024" y2="1024" gradientUnits="userSpaceOnUse">
      <stop stop-color="#9db4c9" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#9db4c9" stop-opacity="0.06"/>
    </linearGradient>
  </defs>

  <rect x="24" y="24" width="976" height="976" rx="232" fill="url(#bg)"/>
  <rect x="24.5" y="24.5" width="975" height="975" rx="231.5" fill="none" stroke="url(#edge)" stroke-width="1.5"/>
  <circle cx="512" cy="488" r="340" fill="url(#glow)"/>
  <circle cx="512" cy="480" r="176" fill="url(#sun)"/>

  <rect x="196" y="650" width="632" height="6" rx="3" fill="#ffe1d0"/>
  <g fill="none" stroke="#7dd3fc" stroke-linecap="round">
    <path d="M300 702h424" stroke-width="5" opacity="0.55"/>
    <path d="M356 744h312" stroke-width="5" opacity="0.36"/>
    <path d="M412 786h200" stroke-width="5" opacity="0.22"/>
    <path d="M462 826h100" stroke-width="4" opacity="0.14"/>
  </g>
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
