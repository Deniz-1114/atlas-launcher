import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Window } from 'happy-dom';

const root = path.join(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
const body = bodyMatch[1].replace(/<script[\s\S]*?<\/script>/gi, '');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate, timeout = 2000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return true;
    await wait(10);
  }
  return false;
}

test('renderer renders the dashboard, endpoints, logs, settings and wizard', async () => {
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

  const realSetInterval = globalThis.setInterval;
  globalThis.setInterval = () => 0;
  globalThis.clearInterval = () => {};
  globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

  const errors = [];
  window.addEventListener('error', (event) => errors.push(event.message));

  try {
    const { createPreviewBridge } = await import('../renderer/mock.js');
    const bridge = createPreviewBridge();
    window.atlas = bridge;
    globalThis.atlas = bridge;

    await import('../renderer/app.js');

    assert.ok(await waitFor(() => window.document.querySelector('#dashboard-view')), 'dashboard renders');
    const dashboardText = window.document.querySelector('#dashboard-view').textContent;
    assert.match(dashboardText, /Atlas Server/);
    assert.match(dashboardText, /Atlas Server is running/);
    assert.match(dashboardText, /View all/);
    assert.match(dashboardText, /Web UI/);

    // Endpoints view
    window.document.querySelector('[data-view="urls"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('#urls-view')));
    const cards = [...window.document.querySelectorAll('.url-card')];
    assert.ok(cards.length >= 8, `expected at least 8 endpoint cards, got ${cards.length}`);
    assert.match(window.document.querySelector('#urls-view').textContent, /WebDAV/);

    // Filter endpoints
    const search = window.document.querySelector('#url-search');
    search.value = 'webdav';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    const visible = cards.filter((card) => !card.hidden);
    assert.ok(visible.length >= 2, 'search narrows the endpoint list');
    window.document.querySelector('[data-action="reset-url-filters"]')?.click();

    // Logs view
    window.document.querySelector('[data-view="logs"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('#log-console')));
    const rows = window.document.querySelectorAll('.log-row');
    assert.ok(rows.length > 5, `expected log rows, got ${rows.length}`);
    assert.match(window.document.querySelector('#log-console').textContent, /Web UI \(LAN\/Tablet\)/);

    // Settings view
    window.document.querySelector('[data-view="settings"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('#settings-view')));
    assert.equal(window.document.querySelector('#set-port').value, '8085');
    const port = window.document.querySelector('#set-port');
    port.value = '9123';
    port.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(window.document.querySelector('#save-bar').hidden, false);

    // Re-open the setup wizard from settings
    window.document.querySelector('[data-action="open-setup"]').click();
    assert.ok(await waitFor(() => window.document.querySelector('.wizard-card')));
    assert.match(window.document.querySelector('.wizard-card').textContent, /Welcome to Atlas/);

    window.document.querySelector('[data-wizard="next"]').click();
    await wait(30);
    assert.match(window.document.querySelector('.wizard-main').textContent, /Where should Atlas live/);

    window.document.querySelector('[data-wizard="next"]').click();
    await wait(30);
    assert.match(window.document.querySelector('.wizard-main').textContent, /Who can connect/);

    window.document.querySelector('[data-wizard="next"]').click();
    await wait(500);
    assert.match(window.document.querySelector('.wizard-main').textContent, /Make it yours/);

    window.document.querySelector('[data-wizard="next"]').click();
    await wait(30);
    assert.match(window.document.querySelector('.wizard-main').textContent, /Install Atlas Server/);

    window.document.querySelector('[data-wizard="close"]').click();
    await wait(30);
    assert.equal(window.document.querySelector('.wizard-card'), null);

    assert.deepEqual(errors, []);
  } finally {
    globalThis.setInterval = realSetInterval;
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    await window.happyDOM.close();
  }
});
