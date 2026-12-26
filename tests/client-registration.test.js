/**
 * Client-half smoke test: run the built bundle's factory against stub services and check that it
 * declares the services it uses and registers both tab types, both bodies and the Markdown preview.
 * A missing `inject` entry or a renamed slot shows up here instead of as a blank sidebar in the GUI.
 */
import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NS, BROWSER_ID, HISTORY_ID, MARKDOWN_ID } from '../src/client/constants.js';

const bundlePath = join(import.meta.dir, '..', 'client.js');

/**
 * Evaluate the built bundle and return its module namespace.
 * @returns {{inject: string[], apply: (ctx: any) => void, source: string}} plugin module.
 */
function loadBundle() {
  const source = readFileSync(bundlePath, 'utf8');
  let loaded;
  const previous = globalThis.window;
  globalThis.window = { __ModuleLoader__: { load: (module) => { loaded = module; } } };
  try {
    // The bundle is generated CommonJS-wrapped source, not an ES module.
    new Function(source)();
  } finally {
    globalThis.window = previous;
  }
  if (loaded === undefined) throw new Error('bundle did not call window.__ModuleLoader__.load');
  expect(loaded.id).toBe('dsh-sidebar-browser-suite');
  const React = {
    createElement: (...args) => ({ args }),
    Fragment: 'fragment',
    useState: (initial) => [initial, () => {}],
    useEffect: () => {},
    useMemo: (factory) => factory(),
    useRef: (value) => ({ current: value }),
    useSyncExternalStore: (subscribe, snapshot) => snapshot(),
  };
  const module = loaded.factory((id) => {
    if (id === 'react') return React;
    throw new Error(`unexpected import in the client bundle: ${id}`);
  });
  return { ...module, source };
}

test('the bundle declares every client service it registers into', () => {
  const { inject } = loadBundle();
  expect([...inject].sort()).toEqual(['documentPreviews', 'locale', 'sidebarRight', 'sidebarRightTabs', 'slots']);
});

test('apply registers the tab types, the bodies, the title and the Markdown preview', () => {
  const plugin = loadBundle();
  const locales = [];
  const types = [];
  const previews = [];
  const slotRegistrations = [];
  const slotOwners = [];
  const disposers = [];
  const ctx = {
    locale: {
      bind: (namespace) => (key) => `${namespace}:${key}`,
      register: (...args) => {
        locales.push(args);
        return () => {};
      },
    },
    sidebarRightTabs: {
      register: (definition) => {
        types.push(definition);
        return () => {};
      },
    },
    documentPreviews: {
      register: (definition) => {
        previews.push(definition);
        return () => {};
      },
    },
    slots: {
      inject: (owner, factory) => {
        slotOwners.push(owner);
        return factory();
      },
      register: (registration, component) => {
        slotRegistrations.push({ registration, component });
        return () => {};
      },
    },
    effect: (factory, label) => {
      expect(typeof label).toBe('string');
      const disposer = factory();
      disposers.push(disposer);
    },
  };

  plugin.apply(ctx);

  expect(locales).toHaveLength(1);
  expect(locales[0][0]).toBe(NS);
  expect(Object.keys(locales[0][1]).sort()).toEqual(['en', 'zh']);

  expect(types.map((type) => type.id)).toEqual([BROWSER_ID, HISTORY_ID]);
  expect(types.every((type) => typeof type.title() === 'string')).toBe(true);
  expect(types.every((type) => type.priority === 'extension')).toBe(true);
  expect(types[0].multiple).toBe(true);
  // keepMounted preserves the desktop webview across tab/session switches; the
  // bun test env has no desktop carrier, so the flag must be false here.
  expect(types[0].keepMounted).toBe(false);
  // Desktop keeps visited browser bodies mounted so the webview survives tab and
  // session switches; this test env has no desktop carrier, so it must be off.
  expect(types[0].keepMounted).toBe(false);
  // The extension band holds the `browser` kind, so the guide only lists what our definition
  // contributes: without a guide entry the built-in browser's start-page door disappears.
  for (const type of types) {
    expect(Array.isArray(type.guide)).toBe(true);
    expect(type.guide.length).toBe(1);
    expect(typeof type.guide[0].id).toBe('string');
    expect(Number.isFinite(type.guide[0].order)).toBe(true);
    expect(typeof type.guide[0].title()).toBe('string');
    expect(typeof type.guide[0].description()).toBe('string');
  }

  expect(previews).toHaveLength(1);
  expect(previews[0].id).toBe(MARKDOWN_ID);
  expect(previews[0].extensions).toEqual(['md', 'markdown']);
  expect(previews[0].loading).toBe('text-pages');

  // The new-tab page is a chain slot: no key, and a selector that always claims the page.
  const page = slotRegistrations.find(({ registration }) => registration.name === 'sidebar.right.tab.guide');
  expect(page).toBeDefined();
  expect(page.registration.priority).toBe(10);
  expect(typeof page.registration.select).toBe('function');
  expect(page.registration.select()).not.toBeNull();
  expect(typeof page.registration.inject).toBe('function');

  const keys = slotRegistrations
    .filter(({ registration }) => registration.name !== 'sidebar.right.tab.guide')
    .map(({ registration }) => `${registration.name}#${registration.key}`);
  expect(keys).toEqual([
    `sidebar.right.pane.tab#${BROWSER_ID}`,
    `sidebar.right.pane.tab#${HISTORY_ID}`,
    `sidebar.right.pane.tab.title#${BROWSER_ID}`,
    `sidebar.right.tab.document#${MARKDOWN_ID}`,
  ]);
  expect(slotRegistrations.every(({ registration }) => registration.locale === NS)).toBe(true);
  expect(slotRegistrations.every(({ component }) => typeof component === 'function')).toBe(true);
  expect(slotOwners).toEqual([
    'sidebar.right.tab.guide',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'sidebar.right.tab.document',
  ]);
  // Copy, two tab types, the new-tab page, two pane bodies, one tab title, the Markdown preview
  // and its body.
  expect(disposers).toHaveLength(9);
});

test('the built bundle carries the history route the host serves', () => {
  const { source } = loadBundle();
  expect(source).toContain('/dsh-sidebar-browser-suite/history');
  expect(source).not.toContain('/api/sidebar-browser-suite');
});

test('the empty browser tab renders the start page instead of a placeholder', () => {
  const { source } = loadBundle();
  // The start page is wired only when its own markup and shortcuts are in the bundle.
  expect(source).toContain('dshss-start-search');
  expect(source).toContain('dshss-start-tiles');
  expect(source).toContain('dshss-start-tile');
  expect(source).toContain('dshss-start-shot');
  expect(source).toContain('dshss-start-card');
  expect(source).toContain('dsh-resource://file/absolute/');
  expect(source).toContain('dshss-guide-card');
  expect(source).toContain('sidebar.right.tab.guide');
  expect(source).not.toContain('browser.start');
});
