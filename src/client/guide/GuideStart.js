/**
 * The suite's own face for the sidebar's new-tab page.
 *
 * It takes over the guide chain slot so the new tab is useful on its own: one
 * field that accepts a URL, a file path, or a filter, the tab kinds the sidebar
 * offers laid out one to three per row, and the pages opened recently in the
 * suite's browser. Nothing here invents a capability: the entries come from the
 * live tab registry, files go through the sidebar's resource pipeline, and the
 * recent pages come from the suite's own history store.
 */
import * as React from 'react';
import { fetchHistory } from '../browser/historyClient.js';
import { fileAddressFor } from '../../shared/address.js';
import { parseBrowserAddress } from '../../shared/url.js';
import { BROWSER_KIND } from '../constants.js';
import { IconGlobe, IconSearch, IconGo } from '../icons.js';
import { TilePreview } from '../browser/pagePreview.js';
import { CSS } from '../styles.js';

const h = React.createElement;

/** How many recent-page tiles the page shows. */
const RECENT_TILES = 6;

/** Text of an entry field, which the registry publishes as a thunk. */
function textOf(value) {
  if (typeof value === 'function') {
    try {
      return String(value() ?? '');
    } catch {
      return '';
    }
  }
  return typeof value === 'string' ? value : '';
}

/** True when the typed text names a file on disk rather than a page. */
function looksLikePath(value) {
  return /^(?:[A-Za-z]:[\\/]|\\\\|\/(?!\/))/.test(value);
}

/**
 * @param {{ t: (key: string, params?: Record<string, string>) => string,
 *   sessionId: string,
 *   tabs: { guide: () => object[], subscribe: (listener: () => void) => () => void },
 *   useTabInfo: () => { tab: { actions: {
 *     openTab: (kind: string, options?: object) => void,
 *     openResource: (address: string, options?: object) => void,
 *     close: () => void } } } }} props - guide page wiring.
 * @returns {React.ReactElement} the new-tab page.
 */
export function GuideStart(props) {
  const t = typeof props.t === 'function' ? props.t : (key) => key;
  const tabs = props.tabs;
  const sessionId = props.sessionId;
  const tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : undefined;
  const tab = tabInfo?.tab;

  const [entries, setEntries] = React.useState(() => (tabs ? tabs.guide() : []));
  const [query, setQuery] = React.useState('');
  const [recent, setRecent] = React.useState([]);
  const [status, setStatus] = React.useState('loading');
  const [failure, setFailure] = React.useState(undefined);

  React.useEffect(() => {
    if (!tabs) return undefined;
    setEntries(tabs.guide());
    return tabs.subscribe(() => setEntries(tabs.guide()));
  }, [tabs]);

  React.useEffect(() => {
    let alive = true;
    fetchHistory()
      .then((data) => {
        if (!alive) return;
        setRecent(Array.isArray(data.entries) ? data.entries : []);
        setStatus('ready');
      })
      .catch(() => {
        if (alive) setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, []);

  const needle = query.trim().toLowerCase();
  const kinds = React.useMemo(() => {
    const sorted = [...entries].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if (needle === '') return sorted;
    return sorted.filter((entry) => textOf(entry.title).toLowerCase().includes(needle)
      || textOf(entry.description).toLowerCase().includes(needle));
  }, [entries, needle]);
  const pages = (needle === ''
    ? recent
    : recent.filter((entry) => (entry.title ?? '').toLowerCase().includes(needle)
      || entry.url.toLowerCase().includes(needle))).slice(0, RECENT_TILES);

  /** @param {string} kind - registered tab kind. */
  const openKind = (kind) => {
    try {
      tab?.actions.openTab(kind, { replaceTab: true });
      tab?.actions.close();
    } catch {
      /* the tab is already gone; nothing to open into */
    }
  };

  /** @param {string} url - page address. */
  const openUrl = (url) => {
    try {
      tab?.actions.openTab(BROWSER_KIND, { params: { url }, replaceTab: true });
      tab?.actions.close();
    } catch {
      /* the tab is already gone; nothing to open into */
    }
  };

  /** @param {string} path - file on disk or inside the workspace. */
  const openPath = (path) => {
    try {
      tab?.actions.openResource(fileAddressFor(sessionId, path), { replaceTab: true });
      tab?.actions.close();
      setFailure(undefined);
    } catch {
      setFailure(t('start.fileFailed'));
    }
  };

  /** @param {string} value - typed text that is not an address or a path. */
  const openNamed = (value) => {
    const kindMatch = kinds.filter((entry) => textOf(entry.title).toLowerCase() === value);
    if (kindMatch.length === 1) {
      openKind(kindMatch[0].kind);
      return;
    }
    if (pages.length === 1) openUrl(pages[0].url);
  };

  const submit = (event) => {
    event.preventDefault();
    const value = query.trim();
    if (value === '') return;
    let origin;
    try {
      origin = window.location.origin;
    } catch {
      origin = undefined;
    }
    if (parseBrowserAddress(value, origin).ok) {
      openUrl(value);
      return;
    }
    if (looksLikePath(value)) {
      openPath(value);
      return;
    }
    openNamed(value.toLowerCase());
  };

  const card = (entry) => {
    const title = textOf(entry.title);
    const description = textOf(entry.description);
    const Icon = typeof entry.icon === 'function' ? entry.icon : IconGlobe;
    return h(
      'button',
      {
        key: `${entry.providerId ?? ''}:${entry.kind}:${entry.id ?? ''}`,
        type: 'button',
        className: 'dshss-guide-card',
        title,
        onClick: () => openKind(entry.kind),
      },
      h('span', { className: 'dshss-guide-cardIcon' }, h(Icon, { size: 18 })),
      h(
        'span',
        { className: 'dshss-guide-cardText' },
        h('span', { className: 'dshss-guide-cardTitle' }, title),
        description !== '' && h('span', { className: 'dshss-guide-cardDesc' }, description),
      ),
    );
  };

  let pagesBody;
  if (status === 'loading' && recent.length === 0) {
    pagesBody = h('div', { className: 'dshss-start-empty' }, '…');
  } else if (status === 'error' && recent.length === 0) {
    pagesBody = h('div', { className: 'dshss-start-empty' }, t('browser.historyError'));
  } else if (pages.length === 0) {
    pagesBody = h(
      'div',
      { className: 'dshss-start-empty' },
      needle === '' ? t('start.recentEmpty') : t('history.noResults'),
    );
  } else {
    pagesBody = h(
      'div',
      { className: 'dshss-start-tiles' },
      pages.map((entry) => {
        const titled = Boolean(entry.title) && entry.title !== entry.url;
        return h(
          'button',
          {
            key: entry.id,
            type: 'button',
            className: 'dshss-start-tile',
            title: entry.url,
            onClick: () => openUrl(entry.url),
          },
          h(TilePreview, { key: entry.url, url: entry.url, favicon: entry.favicon }),
          h('span', { className: 'dshss-start-tileTitle' }, entry.title || entry.url),
          titled ? h('span', { className: 'dshss-start-tileUrl' }, entry.url) : null,
        );
      }),
    );
  }

  return h(
    'div',
    { className: 'dshss-start dshss-guide', 'data-sidebar-suite': 'guide' },
    h('style', null, CSS),
    h(
      'div',
      { className: 'dshss-start-inner' },
      h(
        'form',
        { className: 'dshss-start-search', onSubmit: submit, role: 'search' },
        h(IconSearch, { size: 16 }),
        h('input', {
          type: 'text',
          value: query,
          placeholder: t('guide.searchPlaceholder'),
          'aria-label': t('guide.searchPlaceholder'),
          spellCheck: false,
          autoComplete: 'off',
          onChange: (event) => {
            setQuery(event.target.value);
            setFailure(undefined);
          },
        }),
        needle !== '' && h(
          'button',
          {
            type: 'submit',
            className: 'dshss-tool',
            title: t('start.go'),
            'aria-label': t('start.go'),
          },
          h(IconGo, { size: 15 }),
        ),
      ),
      h(
        'p',
        { className: failure === undefined ? 'dshss-guide-hint' : 'dshss-guide-hint dshss-guide-failure' },
        failure ?? t('guide.hint'),
      ),
      kinds.length === 0
        ? h('div', { className: 'dshss-start-empty' }, t('guide.entriesEmpty'))
        : h('div', { className: 'dshss-guide-grid' }, kinds.map(card)),
      h(
        'section',
        { className: 'dshss-start-section' },
        h('h3', { className: 'dshss-start-heading' }, t('start.recentSection')),
        pagesBody,
      ),
    ),
  );
}
