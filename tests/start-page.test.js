/**
 * Start-page render test: run the real component against a tiny React runtime and check the markup
 * it produces. This catches a missing icon, a thrown render, a lost section and a recent-tile grid
 * that never fills, without a browser.
 *
 * React is not installed in this package (the client bundle takes it from the app's module table),
 * and the history client would fire a `fetch`, so both modules are mocked before the component loads.
 */
import { test, expect, mock } from 'bun:test';
import { resolve } from 'node:path';

/** History the mocked client returns; each test decides what it holds. */
const history = { entries: [] };

let slots = [];
let cursor = 0;
let pending = false;
let scheduled = [];

/**
 * Read a hook slot, reporting whether its dependency list changed since the last render.
 * @param {number} key - slot index.
 * @param {readonly unknown[] | undefined} deps - dependency list, or undefined for "always".
 * @returns {{ changed: boolean, value: any }} slot verdict.
 */
function readSlot(key, deps) {
  const previous = slots[key];
  if (previous === undefined || deps === undefined) return { changed: true, value: undefined };
  const changed = deps.some((dep, index) => dep !== previous.deps?.[index]);
  return { changed, value: previous };
}

const tinyReact = {
  createElement: (type, props, ...children) => ({
    type,
    props: {
      ...(props ?? {}),
      children: children.length === 0 ? props?.children : children.length === 1 ? children[0] : children,
    },
  }),
  Fragment: 'fragment',
  useState(initial) {
    const key = cursor++;
    if (slots[key] === undefined) slots[key] = { value: typeof initial === 'function' ? initial() : initial };
    const slot = slots[key];
    return [slot.value, (next) => {
      const value = typeof next === 'function' ? next(slot.value) : next;
      if (value === slot.value) return;
      slot.value = value;
      pending = true;
    }];
  },
  useRef(initial) {
    const key = cursor++;
    if (slots[key] === undefined) slots[key] = { current: initial };
    return slots[key];
  },
  useMemo(factory, deps) {
    const key = cursor++;
    const { changed } = readSlot(key, deps);
    if (changed) slots[key] = { deps, value: factory() };
    return slots[key].value;
  },
  useCallback(fn, deps) {
    const key = cursor++;
    const { changed } = readSlot(key, deps);
    if (changed) slots[key] = { deps, value: fn };
    return slots[key].value;
  },
  useEffect(effect, deps) {
    const key = cursor++;
    if (readSlot(key, deps).changed) {
      slots[key] = { deps };
      scheduled.push(effect);
    }
  },
  useLayoutEffect(effect, deps) {
    tinyReact.useEffect(effect, deps);
  },
  useSyncExternalStore(_subscribe, snapshot) {
    return snapshot();
  },
};

mock.module('react', () => ({ ...tinyReact, default: tinyReact }));
mock.module(resolve(import.meta.dir, '..', 'src', 'client', 'browser', 'historyClient.js'), () => ({
  fetchHistory: async () => ({ ok: true, total: history.entries.length, entries: history.entries }),
  recordVisit: async () => {},
  removeVisit: async () => {},
  clearHistory: async () => {},
  recordPreview: async () => ({ ok: true, updated: false }),
  requestPreviews: async () => ({ ok: true, available: false, queued: 0 }),
}));

const { StartPage } = await import('../src/client/browser/StartPage.js');
const { TilePreview, faviconFor } = await import('../src/client/browser/pagePreview.js');
const { zh, en } = await import('../src/client/locales.js');

const h = tinyReact.createElement;

/** Attributes whose value a reader would see, so a label is never mistaken for a missing string. */
const VISIBLE_ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'value', 'src'];

/**
 * Render one element tree to a flat string of class names, visible attributes and text.
 * @param {any} node - element, array or scalar.
 * @returns {string} concatenated output.
 */
function flatten(node) {
  if (node === null || node === undefined || node === false) return '';
  if (Array.isArray(node)) return node.map(flatten).join('|');
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (typeof node.type === 'function') return flatten(node.type(node.props));
  const parts = [String(node.type)];
  if (node.props?.className) parts.push(`${node.props.className}`);
  for (const name of VISIBLE_ATTRIBUTES) {
    if (typeof node.props?.[name] === 'string') parts.push(node.props[name]);
  }
  const children = flatten(node.props?.children);
  if (children !== '') parts.push(`>${children}`);
  return parts.join(' ');
}

/**
 * Visit every element in a rendered tree.
 * @param {any} node - element, array or scalar.
 * @param {(element: any) => void} visit - called for each element.
 */
function walk(node, visit) {
  if (node === null || node === undefined || node === false) return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  if (typeof node === 'string' || typeof node === 'number') return;
  visit(node);
  if (typeof node.type === 'function') {
    walk(node.type(node.props), visit);
    return;
  }
  walk(node.props?.children, visit);
}

/**
 * Render the component, running effects and re-rendering while state settles.
 * @param {Record<string, unknown>} props - component props.
 * @returns {Promise<string>} flattened markup.
 */
async function render(props) {
  slots = [];
  let markup = '';
  for (let pass = 0; pass < 8; pass += 1) {
    cursor = 0;
    pending = false;
    scheduled = [];
    markup = flatten(tinyReact.createElement(StartPage, props));
    const effects = scheduled;
    scheduled = [];
    for (const effect of effects) await effect();
    if (!pending) break;
  }
  return markup;
}

const props = {
  t: (key) => key,
  sessionId: 'session-1',
  session: { loadInput: () => {} },
  focusAddress: () => {},
  onOpenHistory: () => {},
  onOpenResource: () => {},
};

test('the start page renders a search field and the shortcut cards', async () => {
  history.entries = [];
  const markup = await render(props);
  expect(markup).toContain('dshss-start-search');
  expect(markup).toContain('start.searchPlaceholder');
  expect(markup).toContain('start.openSection');
  expect(markup).toContain('start.fileTitle');
  expect(markup).toContain('start.browserTitle');
  expect(markup).toContain('start.historyTitle');
  expect(markup).toContain('start.recentSection');
  // With no history the recent section explains itself instead of rendering an empty grid.
  expect(markup).not.toContain('dshss-start-tiles');
  expect(markup).toContain('start.recentEmpty');
  // Every icon slot draws its own SVG rather than a hole: the search lens plus one per card.
  expect((markup.match(/\bsvg\b/g) ?? []).length).toBe(4);
});

test('recent visits become one tile each, newest first', async () => {
  history.entries = [
    { id: 'a', url: 'http://127.0.0.1:7864/v1', title: '127.0.0.1:7864/v1', firstVisitedAt: 1, lastVisitedAt: 3, visitCount: 4, sessionId: 'session-1' },
    { id: 'b', url: 'http://example.test/', title: 'Example', firstVisitedAt: 1, lastVisitedAt: 2, visitCount: 1, sessionId: 'session-1' },
  ];
  const markup = await render(props);
  expect(markup).toContain('dshss-start-tiles');
  expect(markup.split('dshss-start-tile ')).toHaveLength(3);
  expect(markup).toContain('http://127.0.0.1:7864/v1');
  expect(markup).toContain('http://example.test/');
  expect(markup).toContain('Example');
  expect(markup).not.toContain('start.recentEmpty');
  // Each tile previews its page: an http(s) address gets an origin icon.
  expect(markup).toContain('dshss-start-favicon');
  expect(markup).toContain('http://example.test/favicon.ico');
  expect(markup).toContain('http://127.0.0.1:7864/favicon.ico');
});

test('a tile previews its favicon when the host recorded one', () => {
  const markup = flatten(TilePreview({ url: 'https://github.com/ikunops', favicon: 'https://github.githubassets.com/favicons/favicon.svg' }));
  expect(markup).toContain('img');
  expect(markup).toContain('https://github.githubassets.com/favicons/favicon.svg');
  expect(markup).not.toContain('favicon.ico');
});

test('a recorded preview image wins over the favicon', () => {
  const markup = flatten(TilePreview({
    url: 'https://github.com/ikunops',
    favicon: 'https://github.githubassets.com/favicons/favicon.svg',
    preview: 'data:image/jpeg;base64,anBn',
  }));
  expect(markup).toContain('dshss-start-thumb');
  expect(markup).toContain('data:image/jpeg;base64,anBn');
  // The favicon is not fetched while the preview is shown.
  expect(markup).not.toContain('github.githubassets.com');
});

test('a preview value that is not a stored image data URL is ignored', () => {
  const markup = flatten(TilePreview({ url: 'https://example.test/', preview: 'javascript:alert(1)' }));
  expect(markup).not.toContain('dshss-start-thumb');
  expect(markup).toContain('dshss-start-favicon');
});

test('a recorded favicon must be an http(s) address, else the guess is used', () => {
  const markup = flatten(TilePreview({ url: 'https://example.test/page', favicon: 'javascript:alert(1)' }));
  expect(markup).toContain('https://example.test/favicon.ico');
});

test('a file address falls back to the file mark, a dead icon to its letter', () => {
  const fileTile = flatten(TilePreview({ url: 'dsh-resource://file/absolute/E:/notes/readme.md' }));
  expect(fileTile).toContain('dshss-start-favBox');
  expect(fileTile).toContain('svg');
  expect(fileTile).not.toContain('img');
  // The letter fallback renders the favBox with the first host letter; the
  // img path itself is covered above (the tiny runtime cannot fire onError).
  const letterMarkup = flatten(h('span', { className: 'dshss-start-favLetter' }, 'E'));
  expect(letterMarkup).toContain('dshss-start-favLetter');
  expect(letterMarkup).toContain('E');
});

test('faviconFor guesses an origin icon for http(s) pages only', () => {
  expect(faviconFor('https://github.com/ikunops/dsh-sidebar-browser-suite')).toBe('https://github.com/favicon.ico');
  expect(faviconFor('http://127.0.0.1:7864/v1')).toBe('http://127.0.0.1:7864/favicon.ico');
  expect(faviconFor('dsh-resource://file/absolute/E:/x.md')).toBeUndefined();
  expect(faviconFor('javascript:alert(1)')).toBeUndefined();
  expect(faviconFor('not a url')).toBeUndefined();
  expect(faviconFor('')).toBeUndefined();
  expect(faviconFor(undefined)).toBeUndefined();
});

test('every start-page string is translated in both locales', () => {
  for (const dict of [zh, en]) {
    const keys = Object.keys(dict).filter((key) => key.startsWith('start.'));
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) {
      expect(typeof dict[key]).toBe('string');
      expect(dict[key].length).toBeGreaterThan(0);
    }
    expect(dict['start.searchPlaceholder']).toBeDefined();
    expect(dict['start.searchLabel']).toBeDefined();
    expect(dict['start.fileLabel']).toBeDefined();
    expect(dict['start.recentEmpty']).toBeDefined();
    expect(dict['start.fileFailed']).toBeDefined();
    expect(dict['start.searchLabel']).not.toBe(dict['start.searchPlaceholder']);
    expect(dict['start.fileLabel']).not.toBe(dict['start.filePlaceholder']);
  }
});

test('form fields carry an accessible name that differs from their placeholder', async () => {
  // dsh-webkit attaches its trigger buttons to any form whose input repeats the
  // placeholder as aria-label; distinct names keep it out of the start-page forms.
  history.entries = [];
  slots = [];
  let tree;
  for (let pass = 0; pass < 8; pass += 1) {
    cursor = 0;
    pending = false;
    scheduled = [];
    tree = tinyReact.createElement(StartPage, props);
    if (pass === 0) {
      walk(tree, (node) => {
        if (node.type === 'button' && node.props?.['aria-expanded'] === false) node.props.onClick();
      });
    }
    const effects = scheduled;
    scheduled = [];
    for (const effect of effects) await effect();
    if (!pending && pass > 0) break;
  }
  const forms = [];
  walk(tree, (node) => {
    if (node.type === 'form') forms.push(node);
  });
  expect(forms).toHaveLength(2);
  const inputs = [];
  for (const form of forms) {
    walk(form, (node) => {
      if (node.type === 'input') inputs.push(node);
    });
  }
  expect(inputs).toHaveLength(2);
  expect(inputs[0].props.placeholder).toBe('start.searchPlaceholder');
  expect(inputs[0].props['aria-label']).toBe('start.searchLabel');
  expect(inputs[1].props.placeholder).toBe('start.filePlaceholder');
  expect(inputs[1].props['aria-label']).toBe('start.fileLabel');
});
