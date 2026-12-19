# Atlas Launcher

A desktop launcher and control panel for [**Atlas Server**](https://github.com/Deniz-1114/atlas-server).

It fetches the newest `atlas-server` release for your platform from GitHub, verifies the published SHA-256 digest, runs it, and turns everything the server prints into a clean, copyable list of endpoints — no terminal required.

![Atlas Launcher dashboard](docs/dashboard.jpg)

| Endpoints, with copy and open actions | The five-step setup wizard |
| --- | --- |
| ![Endpoint list](docs/endpoints.jpg) | ![Network step of the setup wizard](docs/setup-wizard.jpg) |
| **Live TV, media and radio management** | **Connected players** |
| ![Streams screen](docs/streams.jpg) | ![Clients screen](docs/clients.jpg) |

The extension catalog verifies manifest and artifact hashes before installation, shows support and review status truthfully, and supervises the declared loopback-only process group:

![Extension catalog](docs/extensions.jpg)

```
┌──────────────────────────────────────────────────────────────┐
│  ATLAS  Launcher                       ● Server online       │
├────┬─────────────────────────────────────────────────────────┤
│    │  Overview                                               │
│ ▦  │  Online   18 endpoints   42 library   487 live          │
│ 🔗 │  ┌ Atlas Server ─────────────────────────────────────┐  │
│ ≡  │  │ Atlas Server is running  http://127.0.0.1:8085/   │  │
│    │  │ [Stop] [Restart] [Open web UI]                    │  │
│ ⚙  │  └───────────────────────────────────────────────────┘  │
└────┴─────────────────────────────────────────────────────────┘
```

## What it does

- **Always the latest server build.** Resolves `releases/latest` on `Deniz-1114/atlas-server`, picks `atlas-server-<os>-<arch>[.exe]`, downloads it with progress, verifies its SHA-256 digest (from the GitHub asset metadata, falling back to the release's `SHA256SUMS`), and installs it under the launcher's app-data folder.
- **Lists every URL from the server log.** The startup banner (`Web UI (Local)`, `Web UI (LAN/Tablet)`, `WebDAV Root`, the M3U playlists, the XMLTV guide) is parsed live as the server writes to stdout/stderr. The `/health` JSON is merged in to add provider WebDAV folders and canonical labels. Duplicates are collapsed.
- **Copy, open, export.** Search and filter endpoints by category or location, copy one URL, copy all, or export a `.txt`.
- **A real setup wizard.** First launch walks through the data folder, network mode, port, accounts and launcher behaviour, then downloads, verifies and starts the server. It is published as the Windows setup executable on the [Releases page](https://github.com/Deniz-1114/atlas-launcher/releases).
- **Live logs and status.** Colour-coded log console with search, level filters, auto-scroll, export and the on-disk log file. Health polling shows library, provider, channel and radio counts.
- **Runs like a desktop app.** Start/stop/restart, optional tray mode, open-at-login, auto-start with the launcher, single-instance window, remembered window bounds, and update checks for both the launcher and the server.
- **Live catalog manager.** A full Live TV & EPG screen: curated free-to-air presets, a country picker for the ~200 iptv-org country playlists, remote or local custom `.m3u` lists (6 MB limit), stream health checks, playlist refresh Off/6/12/24 h, TV-guide regions (TR/AZ/BG/CY) plus custom XMLTV URLs, and per-channel favorite/hide/rename/group/source pinning with bulk cleanup.
- **Media and radio.** Browse and import local audio/video files, hard-link a whole music/video folder into the library, delete items, open the generated media playlist, switch the Radio Browser catalog country, search stations, play/report clicks, import them, and manage custom stations.
- **Connected players.** See every client that opened a channel, its IP, platform, request count and streamed bytes, and clear stale history.
- **Extensions.** Browse the [Atlas extension catalog](https://github.com/Deniz-1114/atlas-extensions), verify every manifest hash, then install, update, start, stop or uninstall declared external packages. The catalog's fail-closed helper handles verified artifacts, transactional updates, receipts and backups; the launcher supervises health, logs and loopback-only process groups. Extension management currently requires native Windows x64 and 64-bit Python 3.11+ on `PATH`.
- **LAN security without a server rebuild.** Optional Basic Auth, a password generator, failed-login rate limiting, an IP/CIDR allowlist, an admin token for writes and backups, and HTTPS with a self-signed certificate (fingerprint, SANs, export/import). A small reverse proxy in the launcher fronts the unmodified server; loopback traffic is never challenged.
- **Discovery and power tools.** mDNS/Zeroconf advertising for the web UI and WebDAV, configurable service name, keep-awake with a battery guard below 15%, and automatic recovery after an unexpected server exit (three attempts with backoff, with counters you can reset).
- **Share and restore.** QR codes for every endpoint, copy/open actions, and JSON backup export/restore with optional credential transfer.
- **Looks like Atlas.** Light and dark surfaces with four accent palettes derived from the server's Material 3 interface, English/Turkish UI, `/api/ui-prefs` sync to the web UI, D-pad/keyboard focus navigation, and log category filters (All/Errors/Live+EPG/Auth/Schedule) with copy-visible and `.log` export.

## Install

Download the installer for your platform from [**Releases**](https://github.com/Deniz-1114/atlas-launcher/releases):

| Platform | File |
| --- | --- |
| Windows 10/11 (x64) | `Atlas-Launcher-Setup-<version>.exe` — NSIS setup wizard |
| Linux (x64) | `Atlas-Launcher-<version>-x64.AppImage` or `.deb` |

The builds are unsigned. On Windows, SmartScreen may ask you to confirm the publisher.

### First run

1. **Welcome** — shows your platform, the latest server release and its download size.
2. **Storage** — pick a data folder (default `~/Atlas`). Library, watchlist, YouTube history, caches and the SQLite database live here.
3. **Network** — keep the server on `127.0.0.1` (this PC only) or expose it on `0.0.0.0` (LAN). Port defaults to `8085`; the wizard checks availability.
4. **Options** — multi-user accounts, start with the launcher, open the web UI, launch at login, tray mode.
5. **Install** — downloads the release, verifies SHA-256, starts the server and shows the URLs it reported.

You can rerun the wizard any time from **Settings → Run setup again**, or skip it and start the server from the dashboard.

## How the URL list works

Atlas Server prints its endpoints at startup:

```
Atlas Server v1.2.1 started on http://127.0.0.1:8085
Web UI (Local):       http://127.0.0.1:8085/
Web UI (LAN/Tablet):  http://192.168.1.24:8085/
WebDAV Root (LAN):    http://192.168.1.24:8085/dav/
VLC M3U Playlist:     http://192.168.1.24:8085/playlist.m3u
Live TV M3U Playlist: http://192.168.1.24:8085/live.m3u
Local Media Playlist: http://192.168.1.24:8085/media.m3u
Internet Radio M3U:   http://192.168.1.24:8085/radio.m3u
XMLTV EPG Guide:      http://192.168.1.24:8085/guide.xml.gz
```

The launcher reads those lines as they are produced (`shared/logs.js`), identifies local/LAN/remote hosts, categorises each endpoint by path, and de-duplicates them. It then polls `http://127.0.0.1:<port>/health` and merges the structured URLs from that payload, including each provider's `/dav/<Provider>/` folder. Anything that looks like a URL in any other log line is kept under **Other**, so nothing is silently dropped.

The endpoint list survives a crash/stop (from the last run) and is rebuilt on every start.

## Development

Requirements: **Node.js 22+** and npm. Extension management additionally requires 64-bit **Python 3.11+** on `PATH` and native **Windows x64** for the packages currently in the catalog.

```bash
npm install
npm start          # launch the Electron app
npm test           # 41 unit + renderer + process integration tests
npm run preview    # browser preview with sample data at http://localhost:4173
```

The preview serves `index.html`, which redirects to `renderer/`. It uses `renderer/mock.js` in place of the Electron bridge, with a realistic startup log and simulated download/start/stop. Add `?setup=1` or `#setup` to open the setup wizard, and `&first=1` to preview the first-run variant:

```
http://localhost:4173/renderer/?setup=1
http://localhost:4173/renderer/?setup=1&first=1
```

### Project layout

```
electron/
  main.js                 app lifecycle, windows, tray, IPC, shell integration
  preload.cjs             context-isolated bridge exposed as window.atlas
  lib/server-manager.js   release install, child process, log pump, health poll
  lib/download.js         streaming download + SHA-256 verification
  lib/config-store.js     validated, atomic JSON settings
  lib/paths.js            app-data, binary, log and default data locations
  lib/security-proxy.js   Basic Auth, allowlist, rate limit, admin token, TLS front
  lib/certificates.js     self-signed certificate generation, import/export
  lib/server-api.js       loopback JSON client for /live, /media, /radio, /backup
  lib/mdns.js             Zeroconf advertising for the web UI and WebDAV
  lib/extensions.js       catalog verification, helper lifecycle and process supervision
  vendor/                 bundled fastjsonschema runtime for the Python helper
shared/
  logs.js                 log parser, URL extraction/categorisation/dedupe
  github-release.js       release resolution, asset naming, checksum parsing
renderer/
  index.html, styles.css, app.js, mock.js
scripts/make-icons.js     generates build/icon.png, icon.ico, tray.png from SVG
test/                     node:test suites
```

### Tests

`npm test` runs, among others:

- the real Atlas startup banner through the parser and deduper;
- release asset selection for Windows/macOS/Linux, inline SHA-256 digests, `SHA256SUMS` fallback and version comparison against mocked GitHub payloads;
- streamed download with progress, successful verification, checksum mismatch cleanup and HTTP errors;
- an end-to-end server lifecycle: a fake executable prints the banner, serves `/health`, is detected as online, its URLs are harvested, then it is stopped;
- the security proxy: Basic Auth parsing, CIDR allowlists, admin-token routing, HTTP forwarding and HTTPS termination with a generated certificate;
- the new renderer screens: live catalog, country picker, channel search, media/radio tabs, clients, extensions, log category filters, appearance accents and the QR fallback;
- extension catalog integrity, helper output parsing, loopback health restriction and receipt-bound roots;
- a headless renderer smoke test covering the dashboard, endpoints, filters, logs, settings and all five wizard steps.

### Packaging locally

```bash
npm run dist:win      # Windows NSIS setup (Atlas-Launcher-Setup-<version>.exe)
npm run dist:linux    # AppImage + deb
```

Artifacts land in `release/`. `npm run icons` regenerates the icon set.

## Releasing

The launcher follows the same tag-driven flow as the server:

1. Bump `version` in `package.json` (and `npm install --package-lock-only` to refresh the lockfile).
2. Commit and tag with a matching `v` tag, e.g. `git tag v1.0.0 && git push origin main --tags`.
3. `.github/workflows/release.yml` runs tests, then builds on Windows and Linux and publishes the installers and update metadata to the GitHub Releases page.

`workflow_dispatch` builds the installers without publishing, which is useful for smoke-testing packaging changes.

## Settings and server flags

The launcher stores its own settings in Electron's `userData` directory:

- Windows: `%APPDATA%\Atlas Launcher\config.json`
- macOS: `~/Library/Application Support/Atlas Launcher/config.json`
- Linux: `~/.config/Atlas Launcher/config.json`

Downloaded binaries live in `.../bin`, launcher log copies in `.../logs/atlas-server.log`.

Runtime options map to Atlas Server flags:

| Launcher setting | Flag |
| --- | --- |
| Data folder | `--data-dir <path>` |
| Network mode | `--host 127.0.0.1` / `--host 0.0.0.0` |
| Port | `--port <n>` |
| Multi-user mode | `--multi-user` |
| Public URL | `--public-url <url>` |
| Extra flags | appended verbatim |

`ATLAS_DATA_DIR` is also set in the child environment. The server's working directory is the data folder, so relative paths it creates stay inside it.

## Notes

- The launcher binds to `127.0.0.1` by default. LAN mode is opt-in; the web UI has no password unless multi-user accounts are enabled.
- Closing the window quits the launcher and stops the server unless **Keep running in the tray** is enabled.
- Server binaries are downloaded per release version and old builds are pruned after a successful install. Your data folder is never modified by an update.
- The launcher talks only to `api.github.com`, `github.com` (release assets) and the server on localhost. The renderer has no network access (`connect-src 'self'`) and runs with context isolation, sandboxing and no Node integration.

## License

MIT — see [LICENSE](./LICENSE).
