/**
 * History page render test: the page that replaced the new-tab page (via the guide's "open
 * history" door) must offer a way back to the start page. Run the real component against a tiny
 * React runtime, drive the back button, and check the tab actions it asks for.
 */
import { test, expect, mock } from 'bun:test';
import { resolve } from 'node:path';

/** History the mocked client returns. */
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
};

mock.module('react', () => ({ ...tinyReact, default: tinyReact }));
mock.module(resolve(import.meta.dir, '..', 'src', 'client', 'browser', 'historyClient.js'), () => ({
  fetchHistory: async () => ({ ok: true, total: history.entries.length, entries: history.entries }),
  removeVisit: async () => {},
  clearHistory: async () => {},
}));

const { HistoryPage } = await import('../src/client/history/HistoryPage.js');
const { GUIDE_KIND } = await import('../src/client/constants.js');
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
    tree = tinyReact.createElement(HistoryPage, props);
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
 * Build props around a recording tab.
 * @param {{ calls: string[][] }} log - receives one entry per action call.
 * @returns {Record<string, unknown>} component props.
 */
function propsFor(log) {
  return {
    t: (key) => key,
    useTabInfo: () => ({
      tab: {
        actions: {
          openTab: (kind, options) => log.calls.push(['openTab', kind, JSON.stringify(options)]),
          close: () => log.calls.push(['close']),
        },
      },
    }),
  };
}

test('the history page renders a back-to-start button', async () => {
  history.entries = [];
  const { markup, tree } = await render(propsFor({ calls: [] }));
  expect(markup).toContain('history.back');
  const buttons = collect(tree, 'dshss-page-head').flatMap((head) => collect(head, 'button'));
  const back = buttons.find((button) => button.props.title === 'history.back');
  expect(back).toBeDefined();
  expect(back.props['aria-label']).toBe('history.back');
});

test('the back button replaces this tab with the start page and closes it', async () => {
  history.entries = [];
  const log = { calls: [] };
  const { tree } = await render(propsFor(log));
  const buttons = collect(tree, 'dshss-page-head').flatMap((head) => collect(head, 'button'));
  const back = buttons.find((button) => button.props.title === 'history.back');
  back.props.onClick();
  expect(log.calls).toEqual([
    ['openTab', GUIDE_KIND, JSON.stringify({ replaceTab: true })],
    ['close'],
  ]);
});

test('the back-to-start string is translated in both locales', () => {
  for (const dict of [zh, en]) {
    expect(typeof dict['history.back']).toBe('string');
    expect(dict['history.back'].length).toBeGreaterThan(0);
  }
});
