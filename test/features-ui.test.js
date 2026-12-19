import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Window } from 'happy-dom';

const root = path.join(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)[1].replace(/<script[\s\S]*?<\/script>/gi, '');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate, timeout = 2500) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = predicate();
    if (value) return value;
    await wait(15);
  }
  return null;
}

test('streams, clients, log filters, QR and appearance controls render', async () => {
  const window = new Window({ url: 'http://localhost/renderer/index.html' });
  window.document.body.innerHTML = body;

  const previous = {};
  for (const key of ['window', 'document', 'navigator', 'location', 'HTMLElement', 'Blob', 'URL', 'CustomEvent', 'Event']) {
    previous[key] = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {
      value: key === 'URL' ? window.URL || URL : window[key],
      configurable: true,
      writable: true,
    });
  }
  globalThis.setInterval = () => 0;
  globalThis.clearInterval = () => {};
  globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

  try {
    const { createPreviewBridge } = await import('../renderer/mock.js');
    const bridge = createPreviewBridge();
    window.atlas = bridge;
    globalThis.atlas = bridge;
    await import('../renderer/app.js');

    assert.ok(await waitFor(() => window.document.querySelector('#dashboard-view')), 'dashboard renders');
    assert.match(window.document.querySelector('#dashboard-view').textContent, /View all/);

    // Streams: live tab
    window.document.querySelector('[data-view="streams"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('#streams-view')));
    assert.ok(await waitFor(() => window.document.querySelector('.channel-row')), 'channels load');
    const liveText = window.document.querySelector('#streams-content').textContent;
    assert.match(liveText, /Public free-to-air playlists/);
    assert.match(liveText, /TV guide \(EPG\)/);
    assert.match(liveText, /TRT 1/);
    assert.match(liveText, /Check stream health/);

    // Channel search narrows the list
    const search = window.document.querySelector('#channel-search');
    assert.ok(search, 'channel search exists');
    search.value = 'bnt';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    await wait(30);
    assert.match(window.document.querySelector('.channel-list').textContent, /BNT 1/);
    assert.doesNotMatch(window.document.querySelector('.channel-list').textContent, /TRT 1/);

    // Media tab
    window.document.querySelector('[data-stream-tab="media"]').click();
    await wait(40);
    const mediaText = window.document.querySelector('#streams-content').textContent;
    assert.match(mediaText, /Local media & music/);
    assert.match(mediaText, /Internet radio/);
    assert.match(mediaText, /Ambient Study/);

    // Clients
    window.document.querySelector('[data-view="clients"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('.client-row')), 'clients load');
    const clientsText = window.document.querySelector('#clients-content').textContent;
    assert.match(clientsText, /VLC/);
    assert.match(clientsText, /TRT 1/);
    assert.match(clientsText, /active now/);

    // Extensions: catalog card and unverified warning
    window.document.querySelector('[data-view="extensions"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('.extension-card')), 'extension catalog loads');
    const extensionText = window.document.querySelector('#extensions-content').textContent;
    assert.match(extensionText, /TubeHaus/);
    assert.match(extensionText, /Unverified software/);
    assert.match(extensionText, /Catalog v13/);
    // Logs: category and level filters are independent
    window.document.querySelector('[data-view="logs"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('#log-categories')));
    window.document.querySelector('[data-category="auth"]').click();
    await wait(30);
    const visibleLines = [...window.document.querySelectorAll('#log-console .log-row')].filter((row) => !row.hidden);
    assert.ok(visibleLines.length > 0, 'auth category keeps matching lines');
    assert.ok(visibleLines.every((row) => /auth|blocked|token|login|403|401/i.test(row.textContent)));
    window.document.querySelector('[data-category="all"]').click();
    window.document.querySelector('[data-level="error"]').click();
    await wait(30);
    const errorLines = [...window.document.querySelectorAll('#log-console .log-row')].filter((row) => !row.hidden);
    assert.ok(errorLines.every((row) => /error|failed|crash/i.test(row.textContent)));

    // Settings: appearance and security controls
    window.document.querySelector('[data-view="settings"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('#settings-view')));
    assert.ok(window.document.querySelector('#set-authUsername'));
    assert.ok(window.document.querySelector('#set-allowlist'));
    assert.ok(window.document.querySelector('#set-adminToken'));
    assert.ok(window.document.querySelector('#settings-cert'));
    assert.ok(window.document.querySelector('#settings-stats'));

    window.document.querySelector('[data-action="generate-password"]').click();
    await wait(20);
    const password = window.document.querySelector('#set-authPassword').value;
    assert.ok(password.length >= 16, 'generated password is long');
    assert.equal(window.document.querySelector('#save-bar').hidden, false);

    window.document.querySelector('[data-accent-choice="ocean"]').click();
    assert.equal(window.document.documentElement.dataset.accent, 'ocean');
    const language = window.document.querySelector('#set-language');
    language.value = 'tr';
    language.dispatchEvent(new window.Event('change', { bubbles: true }));
    await wait(60);
    assert.equal(window.document.documentElement.lang, 'tr');
    assert.match(window.document.querySelector('[data-view="settings"] .rail-label').textContent, /Ayarlar/);

    // QR fallback keeps the URL usable in preview mode
    window.document.querySelector('[data-view="urls"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('.url-card [data-qr]')));
    window.document.querySelector('.url-card [data-qr]').click();
    assert.ok(await waitFor(() => window.document.querySelector('.qr-url')), 'QR dialog opens');
    assert.match(window.document.querySelector('.modal').textContent, /QR rendering is available in the desktop app/);
    assert.ok(window.document.querySelector('[data-modal-close]'));
  } finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
