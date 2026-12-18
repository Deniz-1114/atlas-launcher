/**
 * Log parsing and URL extraction for Atlas Server.
 *
 * Atlas prints a banner on startup that is the canonical list of endpoints it
 * serves (web UI local + LAN, WebDAV, playlists, EPG). It also exposes the same
 * set as JSON on /health. This module turns both into one de-duplicated list and
 * is shared by the Electron main process, the browser preview and the tests.
 */

export const URL_CATEGORIES = {
  web: {
    label: 'Web UI',
    description: 'Browse, search and manage your library',
  },
  webdav: {
    label: 'WebDAV',
    description: 'Mount the library in Infuse, VLC, Kodi or Finder',
  },
  'webdav-live': {
    label: 'Live TV (WebDAV)',
    description: 'Live channels mounted as a WebDAV folder',
  },
  playlist: {
    label: 'VLC playlist',
    description: 'Full library playlist for VLC or any M3U player',
  },
  live: {
    label: 'Live TV playlist',
    description: 'M3U playlist with every live channel',
  },
  media: {
    label: 'Local media playlist',
    description: 'Playlist of files found in your media folders',
  },
  radio: {
    label: 'Internet radio',
    description: 'Radio stations exposed as an M3U playlist',
  },
  epg: {
    label: 'EPG guide',
    description: 'XMLTV programme guide for live TV',
  },
  stremio: {
    label: 'Stremio addon',
    description: 'Install Atlas as a Stremio addon',
  },
  health: {
    label: 'Health API',
    description: 'Machine-readable server status and counts',
  },
  other: {
    label: 'Other endpoint',
    description: 'URL discovered in the server log',
  },
};

export const CATEGORY_ORDER = [
  'web',
  'webdav',
  'webdav-live',
  'playlist',
  'live',
  'media',
  'radio',
  'epg',
  'stremio',
  'health',
  'other',
];

const PRIVATE_V4 =
  /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})$/;

const ANSI_RE = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const LOG_PREFIX_RE = /^(\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2})\s+([\s\S]*)$/;
const URL_RE = /\bhttps?:\/\/[^\s<>"'`\\]+/gi;

/** Remove terminal colour codes from a log line. */
export function stripAnsi(value) {
  return String(value ?? '').replace(ANSI_RE, '');
}

/** Drop trailing punctuation that a log message wrapped around a URL. */
export function trimUrl(raw) {
  let url = String(raw ?? '').trim();
  url = url.replace(/^[("'`<\[]+/u, '');
  url = url.replace(/[)\],.;:!?'"”’>]+$/u, '');
  // Keep a trailing slash when it is just the site root (http://host:8085/).
  return url;
}

/** Parse a raw stdout line into timestamp / level / text. */
export function parseLogLine(rawLine) {
  const raw = stripAnsi(rawLine).replace(/\r$/, '');
  let timestamp = '';
  let text = raw;

  const prefixed = raw.match(LOG_PREFIX_RE);
  if (prefixed) {
    timestamp = prefixed[1];
    text = prefixed[2];
  }

  let level = 'info';
  if (/\[(?:ERR|ERROR|FATAL)\]/i.test(text) || /^fatal\b/i.test(text)) {
    level = 'error';
  } else if (/\[(?:WARN|WARNING)\]/i.test(text)) {
    level = 'warn';
  } else if (/\[(?:SERVICE|AUTH|TLS|REQ|WEBDAV|INFO)\]/i.test(text)) {
    level = 'info';
  } else if (!text.trim()) {
    level = 'muted';
  }

  return { raw, timestamp, text: text.trimEnd(), level };
}

/** Decide which part of the server's surface a URL addresses. */
export function classifyUrl(input) {
  let url;
  try {
    url = input instanceof URL ? input : new URL(String(input));
  } catch {
    return 'other';
  }

  const path = url.pathname.replace(/\/+$/, '') || '/';
  const lower = path.toLowerCase();

  if (lower === '/') return 'web';
  if (lower === '/health') return 'health';
  if (lower === '/manifest.json' || lower.startsWith('/stremio')) return 'stremio';
  if (lower === '/dav') return 'webdav';
  if (lower.startsWith('/dav/')) {
    if (/(canli|live|tv)/i.test(lower.slice(5))) return 'webdav-live';
    return 'webdav';
  }
  if (/(^|\/)playlist\.m3u8?$/.test(lower)) return 'playlist';
  if (/(^|\/)live\.m3u8?$/.test(lower)) return 'live';
  if (/(^|\/)media\.m3u8?$/.test(lower)) return 'media';
  if (/(^|\/)radio\.m3u8?$/.test(lower)) return 'radio';
  if (/(^|\/)(guide\.xml(\.gz)?|epg\.xml(\.gz)?)$/.test(lower)) return 'epg';
  return 'other';
}

/** local = this machine, lan = private network, remote = somewhere else. */
export function scopeOf(input) {
  let host;
  try {
    host = new URL(String(input)).hostname.toLowerCase().replace(/^\[|\]$/g, '');
  } catch {
    return 'remote';
  }
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0' || host === '127.0.0.1' || host.startsWith('127.')) {
    return 'local';
  }
  if (PRIVATE_V4.test(host) || host.endsWith('.local') || host.endsWith('.lan')) return 'lan';
  return 'remote';
}

/**
 * Pull every http(s) URL out of one log line, with a label when the server
 * prints one ("Web UI (LAN/Tablet):  http://…").
 */
export function extractUrls(line) {
  const parsed = parseLogLine(line);
  const matches = parsed.text.match(URL_RE) || [];
  const found = [];

  for (const match of matches) {
    const url = trimUrl(match);
    let valid = true;
    try {
      const u = new URL(url);
      valid = u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      valid = false;
    }
    if (!valid) continue;

    const before = parsed.text.slice(0, parsed.text.indexOf(match));
    const named = describeBannerLine(before, url);
    found.push({ url, ...named, timestamp: parsed.timestamp });
  }

  return found;
}

const LABEL_ALIASES = [
  { re: /^web ui\b.*\(local\)/i, label: 'Web UI', category: 'web', scope: 'local', priority: 20 },
  { re: /^web ui\b.*\(lan/i, label: 'Web UI', category: 'web', scope: 'lan', priority: 20 },
  { re: /^webdav root\b/i, label: 'WebDAV', category: 'webdav', scope: 'lan', priority: 20 },
  { re: /^live tv.*webdav/i, label: 'Live TV (WebDAV)', category: 'webdav-live', priority: 20 },
  { re: /^vlc m3u/i, label: 'VLC playlist', category: 'playlist', priority: 20 },
  { re: /^live tv m3u/i, label: 'Live TV playlist', category: 'live', priority: 20 },
  { re: /^local media playlist/i, label: 'Local media playlist', category: 'media', priority: 20 },
  { re: /^internet radio/i, label: 'Internet radio', category: 'radio', priority: 20 },
  { re: /^(xmltv )?epg/i, label: 'EPG guide', category: 'epg', priority: 20 },
  { re: /stremio/i, label: 'Stremio addon', category: 'stremio', priority: 20 },
  { re: /health/i, label: 'Health API', category: 'health', priority: 20 },
  { re: /started on/i, label: 'Server root', category: 'web', priority: 5 },
];

function describeBannerLine(beforeUrl, url) {
  const cleaned = stripAnsi(beforeUrl)
    .replace(LOG_PREFIX_RE, '$2')
    .replace(/[-=*]{3,}/g, ' ')
    .replace(/[:|]\s*$/, '')
    .trim();

  for (const alias of LABEL_ALIASES) {
    if (alias.re.test(cleaned)) {
      return {
        label: alias.label,
        category: alias.category,
        scope: alias.scope || scopeOf(url),
        priority: alias.priority,
      };
    }
  }

  const generic = cleaned.split(/\s{2,}|:\s*/).filter(Boolean).pop() || '';
  const label = generic.length > 0 && generic.length <= 48 ? generic : URL_CATEGORIES[classifyUrl(url)].label;
  return {
    label,
    category: classifyUrl(url),
    scope: scopeOf(url),
    priority: generic ? 10 : 1,
  };
}

const HEALTH_FIELDS = {
  web_ui_url: { label: 'Web UI', category: 'web' },
  webdav_url: { label: 'WebDAV', category: 'webdav' },
  live_webdav_url: { label: 'Live TV (WebDAV)', category: 'webdav-live' },
  playlist_url: { label: 'VLC playlist', category: 'playlist' },
  live_playlist_url: { label: 'Live TV playlist', category: 'live' },
  media_playlist_url: { label: 'Local media playlist', category: 'media' },
  radio_playlist_url: { label: 'Internet radio', category: 'radio' },
  epg_url: { label: 'EPG guide', category: 'epg' },
};

/** Stable identity for de-duplication: host casing, default port and slashes. */
export function urlKey(input) {
  try {
    const u = new URL(String(input));
    const path = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.protocol}//${u.host.toLowerCase()}${path}${u.search}`;
  } catch {
    return String(input);
  }
}

/** Collects URLs from log lines and /health without duplicates. */
export class UrlCollector {
  constructor() {
    this.entries = new Map();
    this.revision = 0;
  }

  add(url, meta = {}) {
    const key = urlKey(url);
    const current = this.entries.get(key);
    const category = meta.category || classifyUrl(url);
    const incoming = {
      id: key,
      url: String(url),
      label: meta.label || URL_CATEGORIES[category].label,
      category: URL_CATEGORIES[category] ? category : 'other',
      scope: meta.scope || scopeOf(url),
      source: meta.source || 'logs',
      priority: Number.isFinite(meta.priority) ? meta.priority : 1,
      firstSeen: Date.now(),
    };

    if (current) {
      const betterLabel = incoming.priority >= (current.priority || 1);
      const betterSource = incoming.source === 'health' && current.source !== 'health';
      if (!betterLabel && !betterSource) return current;

      const merged = {
        ...current,
        url: betterLabel || betterSource ? incoming.url : current.url,
        label: betterLabel ? incoming.label : current.label,
        category: betterLabel ? incoming.category : current.category,
        scope: incoming.scope,
        source: betterSource ? 'health' : current.source,
        priority: Math.max(current.priority || 1, incoming.priority),
      };
      this.entries.set(key, merged);
      this.revision += 1;
      return merged;
    }

    this.entries.set(key, incoming);
    this.revision += 1;
    return incoming;
  }

  ingestLine(line) {
    for (const hit of extractUrls(line)) {
      this.add(hit.url, {
        label: hit.label,
        category: hit.category,
        scope: hit.scope,
        priority: hit.priority,
        source: 'logs',
      });
    }
    return this.list();
  }

  ingestHealth(health) {
    if (!health || typeof health !== 'object') return this.list();

    for (const [field, meta] of Object.entries(HEALTH_FIELDS)) {
      if (typeof health[field] === 'string' && health[field]) {
        this.add(health[field], { ...meta, priority: 40, source: 'health' });
      }
    }

    const lan = health.lan;
    if (lan && typeof lan.primary_url === 'string' && lan.primary_url) {
      this.add(`${lan.primary_url.replace(/\/+$/, '')}/health`, {
        label: 'Health API',
        category: 'health',
        priority: 40,
        source: 'health',
      });
    }

    if (Array.isArray(health.providers)) {
      for (const provider of health.providers) {
        if (provider && typeof provider.dav === 'string' && provider.dav) {
          this.add(provider.dav, {
            label: provider.name || 'Provider',
            category: 'webdav',
            priority: 35,
            source: 'health',
          });
        }
      }
    }

    return this.list();
  }

  list() {
    const rank = (category) => {
      const index = CATEGORY_ORDER.indexOf(category);
      return index === -1 ? CATEGORY_ORDER.length : index;
    };
    const scopeRank = { local: 0, lan: 1, remote: 2 };

    return [...this.entries.values()].sort((a, b) => {
      const byCategory = rank(a.category) - rank(b.category);
      if (byCategory !== 0) return byCategory;
      const byScope = (scopeRank[a.scope] ?? 3) - (scopeRank[b.scope] ?? 3);
      if (byScope !== 0) return byScope;
      return a.label.localeCompare(b.label);
    });
  }

  clear() {
    this.entries.clear();
    this.revision += 1;
  }
}

/** Turn a URL into a human friendly endpoint summary for the renderer. */
export function describeUrlEntry(entry) {
  const meta = URL_CATEGORIES[entry.category] || URL_CATEGORIES.other;
  return {
    ...entry,
    categoryLabel: meta.label,
    description: meta.description,
    scopeLabel: entry.scope === 'local' ? 'This PC' : entry.scope === 'lan' ? 'LAN' : 'Remote',
  };
}
