/**
 * Browser session controller test: drive the desktop (webview) path against a
 * fake bridge and a fake <webview> element and assert the load discipline.
 *
 * The regression this guards: `dom-ready` fires after EVERY committed document,
 * not just the first one. If the handler re-issued the current stack entry each
 * time, every commit would start another load — the page would refresh forever.
 * Only an explicitly pending request may start a load.
 */
import { test, expect, mock } from 'bun:test';
import { resolve } from 'node:path';

// The controller records visits through the history client; keep the test offline.
const faviconCalls = [];
mock.module(resolve(import.meta.dir, '..', 'src', 'client', 'browser', 'historyClient.js'), () => ({
  fetchHistory: async () => ({ entries: [], total: 0 }),
  recordVisit: async () => ({ ok: true }),
  recordFavicon: async (entry) => {
    faviconCalls.push({ ...entry });
    return { ok: true, updated: true };
  },
  recordPreview: async () => ({ ok: true, updated: false }),
  requestPreviews: async () => ({ ok: true, available: false, queued: 0 }),
  removeVisit: async () => ({ ok: true }),
  clearHistory: async () => ({ ok: true }),
}));

const { createBrowserSession } = await import('../src/client/browser/BrowserController.js');

/**
 * A minimal <webview> stand-in: records loadURL calls and dispatches events.
 * @returns {any} fake element.
 */
function makeFakeWebview() {
  const listeners = new Map();
  const element = {
    className: '',
    dataset: {},
    loadURLCalls: [],
    addEventListener(name, handler) {
      const list = listeners.get(name);
      if (list) list.push(handler);
      else listeners.set(name, [handler]);
    },
    removeEventListener() {},
    setAttribute() {},
    remove() {},
    loadURL(url) {
      element.loadURLCalls.push(url);
      return Promise.resolve();
    },
    getURL() {
      return element.loadURLCalls[element.loadURLCalls.length - 1] ?? '';
    },
    getTitle() {
      return '';
    },
    isLoading() {
      return false;
    },
    canGoBack() {
      return false;
    },
    canGoForward() {
      return false;
    },
    clearHistory() {},
    dispatch(name, event) {
      for (const handler of [...(listeners.get(name) ?? [])]) handler(event ?? {});
    },
  };
  return element;
}

/** Install the fake desktop bridge, a document and a Map-backed localStorage; restore undoes all. */
function installDesktop() {
  const savedDesktop = globalThis.dshDesktop;
  const savedDocument = globalThis.document;
  const savedStorage = globalThis.localStorage;
  let created;
  globalThis.dshDesktop = {
    protocolVersion: 1,
    browser: {
      acquire: async () => ({ lease: 'lease-1', partition: 'part-1' }),
      release: async () => {},
      onOpenRequested: () => () => {},
    },
  };
  globalThis.document = {
    createElement() {
      created = makeFakeWebview();
      return created;
    },
  };
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  return {
    element: () => created,
    restore() {
      if (savedDesktop === undefined) delete globalThis.dshDesktop;
      else globalThis.dshDesktop = savedDesktop;
      if (savedDocument === undefined) delete globalThis.document;
      else globalThis.document = savedDocument;
      if (savedStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = savedStorage;
    },
  };
}

/** The container the controller appends the guest to. */
const container = { appendChild() {} };

/** Drain the pending acquire/createGuest microtasks. */
function settle() {
  return new Promise((done) => setTimeout(done, 0));
}

test('a committed page fires dom-ready again without starting another load', async () => {
  const desktop = installDesktop();
  try {
    const session = createBrowserSession({ tabId: 't1', sessionId: 's1' });
    session.attach(container, 'https://example.com/');
    await settle();
    const el = desktop.element();
    expect(el).toBeDefined();

    // First dom-ready (the about:blank bootstrap): the pending URL is consumed once.
    el.dispatch('dom-ready');
    expect(el.loadURLCalls).toEqual(['https://example.com/']);

    // Every later document (the page itself, a reload, a redirect) must not re-issue it.
    el.dispatch('dom-ready');
    el.dispatch('dom-ready');
    expect(el.loadURLCalls).toEqual(['https://example.com/']);

    // An explicit navigation still loads, and its commit does not loop either.
    session.navigateTo('https://example.com/next');
    expect(el.loadURLCalls).toEqual(['https://example.com/', 'https://example.com/next']);
    el.dispatch('dom-ready');
    el.dispatch('did-navigate');
    expect(el.loadURLCalls).toEqual(['https://example.com/', 'https://example.com/next']);

    session.dispose();
  } finally {
    desktop.restore();
  }
});

test('a restored stack loads its current entry exactly once on the first dom-ready', async () => {
  const desktop = installDesktop();
  const key = 'dsh-sidebar-suite.browser.v1.s2';
  try {
    localStorage.setItem(key, JSON.stringify({
      version: 1,
      byTab: { t2: { entries: [{ url: 'https://restored.example/page' }], index: 0 } },
    }));
    const session = createBrowserSession({ tabId: 't2', sessionId: 's2' });
    session.attach(container);
    await settle();
    const el = desktop.element();
    expect(el).toBeDefined();

    el.dispatch('dom-ready');
    expect(el.loadURLCalls).toEqual(['https://restored.example/page']);
    el.dispatch('dom-ready');
    el.dispatch('dom-ready');
    expect(el.loadURLCalls).toEqual(['https://restored.example/page']);

    session.dispose();
  } finally {
    // Restore runs first and cannot throw: a throwing cleanup would leak the
    // fake desktop bridge into the next test file (bun runs files in one process).
    desktop.restore();
  }
});

test('the webview favicon is recorded once per page and icon', async () => {
  const desktop = installDesktop();
  faviconCalls.length = 0;
  try {
    const session = createBrowserSession({ tabId: 't3', sessionId: 's3' });
    session.attach(container, 'https://example.com/');
    await settle();
    const el = desktop.element();

    el.dispatch('dom-ready');
    el.dispatch('did-navigate');
    expect(session.getState().entries[0].url).toBe('https://example.com/');

    el.dispatch('page-favicon-updated', { favicons: ['https://example.com/icon.png'] });
    expect(faviconCalls).toEqual([{ url: 'https://example.com/', favicon: 'https://example.com/icon.png' }]);

    // The same icon again (a reload re-reports it) records nothing new.
    el.dispatch('page-favicon-updated', { favicons: ['https://example.com/icon.png'] });
    expect(faviconCalls).toHaveLength(1);

    // A different page resets the suppression.
    session.navigateTo('https://example.com/next');
    el.dispatch('dom-ready');
    el.dispatch('did-navigate');
    el.dispatch('page-favicon-updated', { favicons: ['https://example.com/icon.png'] });
    expect(faviconCalls).toEqual([
      { url: 'https://example.com/', favicon: 'https://example.com/icon.png' },
      { url: 'https://example.com/next', favicon: 'https://example.com/icon.png' },
    ]);

    // Non-http(s) candidates (data: blobs) are never stored.
    el.dispatch('page-favicon-updated', { favicons: ['data:image/png;base64,AAAA'] });
    expect(faviconCalls).toHaveLength(2);

    session.dispose();
  } finally {
    desktop.restore();
  }
});
