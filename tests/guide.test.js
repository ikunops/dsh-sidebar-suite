/**
 * New-tab page render test: run the real guide component against a tiny React runtime and drive it
 * the way a reader would — open a door, type a URL, type a file path. This is the page that
 * replaces the shipped guide, so a wrong slot wiring or a lost action shows up here.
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

const { GuideStart } = await import('../src/client/guide/GuideStart.js');
const { BROWSER_KIND } = await import('../src/client/constants.js');
const { zh, en } = await import('../src/client/locales.js');

/** Attributes whose value a reader would see, so a label is never mistaken for a missing string. */
const VISIBLE_ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'value'];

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
 * Collect every element of a tree whose class list contains a token.
 * @param {any} node - element, array or scalar.
 * @param {string} token - class name to match.
 * @returns {any[]} matching elements, in render order.
 */
function collect(node, token, found = []) {
  if (node === null || node === undefined || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const child of node) collect(child, token, found);
    return found;
  }
  if (typeof node.type === 'function') {
    collect(node.type(node.props), token, found);
    return found;
  }
  const classes = String(node.props?.className ?? '').split(/\s+/);
  if (String(node.type) === token || classes.includes(token)) found.push(node);
  collect(node.props?.children, token, found);
  return found;
}

/**
 * Render the component, running effects and re-rendering while state settles.
 * @param {Record<string, unknown>} props - component props.
 * @returns {Promise<{ markup: string, tree: any }>} flattened markup and the last tree.
 */
async function settle(props) {
  let tree;
  let markup = '';
  for (let pass = 0; pass < 8; pass += 1) {
    cursor = 0;
    pending = false;
    scheduled = [];
    tree = tinyReact.createElement(GuideStart, props);
    markup = flatten(tree);
    const effects = scheduled;
    scheduled = [];
    for (const effect of effects) await effect();
    if (!pending) break;
  }
  return { markup, tree };
}

/**
 * First render of a test: hook state starts empty.
 * @param {Record<string, unknown>} props - component props.
 * @returns {Promise<{ markup: string, tree: any }>} flattened markup and the tree.
 */
function render(props) {
  slots = [];
  return settle(props);
}

/**
 * Build props around a recording tab and a fixed door list.
 * @param {{ calls: string[][] }} log - receives one entry per action call.
 * @returns {Record<string, unknown>} component props.
 */
function propsFor(log) {
  return {
    t: (key) => key,
    sessionId: 'session-1',
    tabs: {
      guide: () => [
        { providerId: 'p', kind: 'files', id: 'files', order: 10, title: () => 'Files', description: () => 'Browse the workspace' },
        { providerId: 'p', kind: 'context', id: 'context', order: 20, title: () => 'Context' },
      ],
      subscribe: () => () => {},
    },
    useTabInfo: () => ({
      tab: {
        actions: {
          openTab: (kind, options) => log.calls.push(['openTab', kind, JSON.stringify(options)]),
          openResource: (address, options) => log.calls.push(['openResource', address, JSON.stringify(options)]),
          close: () => log.calls.push(['close']),
        },
      },
    }),
  };
}

/** @param {any} element - a form element. */
function submit(element) {
  element.props.onSubmit({ preventDefault: () => {} });
}

test('the new-tab page lists a door per registered kind', async () => {
  history.entries = [];
  const log = { calls: [] };
  const { markup, tree } = await render(propsFor(log));
  expect(markup).toContain('dshss-guide');
  expect(markup).toContain('guide.searchPlaceholder');
  expect(markup).toContain('guide.hint');
  expect(markup).toContain('Files');
  expect(markup).toContain('Browse the workspace');
  expect(markup).toContain('Context');
  expect(collect(tree, 'dshss-guide-card')).toHaveLength(2);
  expect(markup).toContain('start.recentSection');
  expect(markup).toContain('start.recentEmpty');
});

test('the search field keeps its accessible name distinct from the placeholder', async () => {
  history.entries = [];
  const { tree } = await render(propsFor({ calls: [] }));
  const [input] = collect(tree, 'dshss-start-search').flatMap((form) => collect(form, 'input'));
  expect(input.props.placeholder).toBe('guide.searchPlaceholder');
  expect(input.props['aria-label']).toBe('guide.searchLabel');
});

test('opening a door replaces this tab and closes it', async () => {
  history.entries = [];
  const log = { calls: [] };
  const { tree } = await render(propsFor(log));
  const [first] = collect(tree, 'dshss-guide-card');
  first.props.onClick();
  expect(log.calls).toEqual([
    ['openTab', 'files', JSON.stringify({ replaceTab: true })],
    ['close'],
  ]);
});

test('a typed URL opens in the suite browser', async () => {
  history.entries = [];
  const log = { calls: [] };
  const props = propsFor(log);
  const { tree } = await render(props);
  const [input] = collect(tree, 'dshss-start-search').flatMap((form) => collect(form, 'input'));
  input.props.onChange({ target: { value: 'https://example.test/x' } });
  const { tree: next } = await settle(props);
  submit(collect(next, 'dshss-start-search')[0]);
  expect(log.calls[0]).toEqual(['openTab', BROWSER_KIND, JSON.stringify({ params: { url: 'https://example.test/x' }, replaceTab: true })]);
});

test('a typed file path opens the preview by absolute address', async () => {
  history.entries = [];
  const log = { calls: [] };
  const props = propsFor(log);
  const { tree } = await render(props);
  const [input] = collect(tree, 'dshss-start-search').flatMap((form) => collect(form, 'input'));
  input.props.onChange({ target: { value: 'D:/项目/README.md' } });
  const { tree: next } = await settle(props);
  submit(collect(next, 'dshss-start-search')[0]);
  expect(log.calls[0][0]).toBe('openResource');
  expect(log.calls[0][1]).toBe('dsh-resource://file/absolute/D:/%E9%A1%B9%E7%9B%AE/README.md');
  expect(log.calls[1]).toEqual(['close']);
});

test('every guide-page string is translated in both locales', () => {
  for (const dict of [zh, en]) {
    const keys = Object.keys(dict).filter((key) => key.startsWith('guide.'));
    expect(keys.length).toBeGreaterThanOrEqual(3);
    for (const key of keys) {
      expect(typeof dict[key]).toBe('string');
      expect(dict[key].length).toBeGreaterThan(0);
    }
    expect(dict['guide.searchPlaceholder']).toBeDefined();
    expect(dict['guide.hint']).toBeDefined();
    expect(dict['guide.entriesEmpty']).toBeDefined();
  }
});
