/**
 * Client half: an enhanced sidebar browser, a full history page, and a Markdown
 * document view with a clickable heading outline.
 *
 * Every registration is disposed with the plugin run, so disabling the bundle
 * removes the tab types, the document renderer, and the copy together.
 */
import { NS, BROWSER_KIND, BROWSER_ID, HISTORY_KIND, HISTORY_ID, MARKDOWN_ID } from './constants.js';
import { zh, en } from './locales.js';
import { IconGlobe, IconClock } from './icons.js';
import { BrowserBody } from './browser/BrowserBody.js';
import { BrowserTitle } from './browser/BrowserTitle.js';
import { HistoryPage } from './history/HistoryPage.js';
import { GuideStart } from './guide/GuideStart.js';
import { MarkdownOutlineBody } from './markdown/MarkdownOutlineBody.js';

/** Services the suite registers into. */
export const inject = ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs', 'documentPreviews'];

/** The desktop carrier, detected by the same rule the browser session uses. */
const desktop = typeof globalThis !== 'undefined'
  && globalThis.dshDesktop !== undefined
  && globalThis.dshDesktop.protocolVersion === 1;

/**
 * Register the suite for the plugin lifetime.
 * @param {any} ctx - client plugin context.
 */
export function apply(ctx) {
  const t = ctx.locale.bind(NS);

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'sidebar-browser-suite: copy');

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: BROWSER_ID,
    kind: BROWSER_KIND,
    multiple: true,
    priority: 'extension',
    // Desktop tabs declare keepMounted so the sidebar preserves the webview's
    // DOM across tab switches, session switches, collapse and floating; without
    // it every switch disposes the session and the page reloads on return.
    keepMounted: desktop,
    title: () => t('browser.tabTitle'),
    // The extension band holds this kind, and the guide only lists entries of the type in force:
    // without this the built-in browser's start-page door would vanish with the takeover.
    guide: [{
      id: 'new',
      order: 30,
      title: () => t('browser.guideTitle'),
      description: () => t('browser.guideDescription'),
      icon: IconGlobe,
    }],
  }), 'sidebar-browser-suite: browser type');

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: HISTORY_ID,
    kind: HISTORY_KIND,
    priority: 'extension',
    title: () => t('history.tabTitle'),
    guide: [{
      id: 'open',
      order: 40,
      title: () => t('history.guideTitle'),
      description: () => t('history.guideDescription'),
      icon: IconClock,
    }],
  }), 'sidebar-browser-suite: history type');

  // Take over the new-tab page: the shipped guide lists doors but cannot accept a URL or a path.
  // A chain entry wins over the fallback page, and the doors still come from the live registry.
  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.guide', () => ctx.slots.register(
    {
      name: 'sidebar.right.tab.guide',
      priority: 10,
      locale: NS,
      select: () => ({}),
      inject: (sessionId) => ({ sessionId, tabs: ctx.sidebarRightTabs }),
    },
    GuideStart,
  )), 'sidebar-browser-suite: new tab page');

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: BROWSER_ID, locale: NS },
    BrowserBody,
  )), 'sidebar-browser-suite: browser body');

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: HISTORY_ID, locale: NS },
    HistoryPage,
  )), 'sidebar-browser-suite: history body');

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab.title', key: BROWSER_ID, locale: NS },
    BrowserTitle,
  )), 'sidebar-browser-suite: browser title');

  ctx.effect(() => ctx.documentPreviews.register({
    id: MARKDOWN_ID,
    extensions: ['md', 'markdown'],
    priority: 'extension',
    title: () => t('markdown.viewerLabel'),
    loading: 'text-pages',
    wrap: false,
  }), 'sidebar-browser-suite: markdown metadata');

  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register(
    { name: 'sidebar.right.tab.document', key: MARKDOWN_ID, locale: NS },
    MarkdownOutlineBody,
  )), 'sidebar-browser-suite: markdown body');
}
