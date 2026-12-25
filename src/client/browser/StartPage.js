/**
 * The browser's start page, shown while the tab has no page loaded: one search
 * field that both filters recent pages and accepts a URL, a short list of
 * shortcuts, and tiles for the most recently opened pages.
 *
 * Everything here is real: recent pages come from the suite's own history store
 * (`fetchHistory`), files open through the sidebar's resource pipeline with a
 * session file address, and the tab kinds are the suite's own registrations.
 */
import * as React from 'react';
import { fetchHistory } from './historyClient.js';
import { fileAddressFor } from '../../shared/address.js';
import { parseBrowserAddress } from '../../shared/url.js';
import { TilePreview } from './pagePreview.js';
import { IconFile, IconGlobe, IconClock, IconSearch, IconGo } from '../icons.js';

const h = React.createElement;

/** How many recent-page tiles the section shows. */
const RECENT_TILES = 6;

/**
 * @param {{ t: (key: string, params?: Record<string, string>) => string,
 *   sessionId: string,
 *   session: { loadInput: (raw: string) => void },
 *   focusAddress: () => void,
 *   onOpenHistory: () => void,
 *   onOpenResource: (address: string) => void }} props - start page wiring.
 * @returns {React.ReactElement} the start page.
 */
export function StartPage(props) {
  const { t, sessionId, session, focusAddress, onOpenHistory, onOpenResource } = props;
  const [query, setQuery] = React.useState('');
  const [entries, setEntries] = React.useState([]);
  const [status, setStatus] = React.useState('loading');
  const [fileOpen, setFileOpen] = React.useState(false);
  const [filePath, setFilePath] = React.useState('');
  const [fileFailure, setFileFailure] = React.useState(undefined);

  React.useEffect(() => {
    let alive = true;
    fetchHistory()
      .then((data) => {
        if (!alive) return;
        setEntries(Array.isArray(data.entries) ? data.entries : []);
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
  const matches = needle === ''
    ? entries
    : entries.filter((entry) => (entry.title ?? '').toLowerCase().includes(needle) || entry.url.toLowerCase().includes(needle));
  const tiles = matches.slice(0, RECENT_TILES);

  /** @param {string} value - typed text. */
  const looksLikeAddress = (value) => {
    let origin;
    try {
      origin = window.location.origin;
    } catch {
      origin = undefined;
    }
    return parseBrowserAddress(value, origin).ok;
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const value = query.trim();
    if (value === '') return;
    if (looksLikeAddress(value)) {
      session.loadInput(value);
      return;
    }
    // Text that is not an address opens the single page it matches, if there is exactly one.
    if (matches.length === 1) session.loadInput(matches[0].url);
  };

  const submitPath = (event) => {
    event.preventDefault();
    const value = filePath.trim();
    if (value === '') {
      setFileFailure(t('browser.error.empty'));
      return;
    }
    try {
      onOpenResource(fileAddressFor(sessionId, value));
      setFileFailure(undefined);
      setFilePath('');
      setFileOpen(false);
    } catch {
      setFileFailure(t('start.fileFailed'));
    }
  };

  const card = (options) => h(
    'div',
    { key: options.key, className: 'dshss-start-card' },
    h('span', { className: 'dshss-start-cardIcon' }, h(options.icon, { size: 18 })),
    h(
      'span',
      { className: 'dshss-start-cardText' },
      h('span', { className: 'dshss-start-cardTitle' }, options.title),
      h('span', { className: 'dshss-start-cardDesc' }, options.description),
    ),
    h(
      'button',
      {
        type: 'button',
        className: 'dshss-start-open',
        'aria-expanded': options.expanded,
        onClick: options.onOpen,
      },
      t('start.openAction'),
    ),
  );

  let recentBody;
  if (status === 'loading' && entries.length === 0) {
    recentBody = h('div', { className: 'dshss-start-empty' }, '…');
  } else if (status === 'error' && entries.length === 0) {
    recentBody = h('div', { className: 'dshss-start-empty' }, t('browser.historyError'));
  } else if (tiles.length === 0) {
    recentBody = h(
      'div',
      { className: 'dshss-start-empty' },
      needle === '' ? t('start.recentEmpty') : t('history.noResults'),
    );
  } else {
    recentBody = h(
      'div',
      { className: 'dshss-start-tiles' },
      tiles.map((entry) => h(
        'button',
        {
          key: entry.id,
          type: 'button',
          className: 'dshss-start-tile',
          title: entry.url,
          onClick: () => session.loadInput(entry.url),
        },
        h(TilePreview, { key: entry.url, url: entry.url, favicon: entry.favicon }),
        h('span', { className: 'dshss-start-tileTitle' }, entry.title || entry.url),
        entry.title && entry.title !== entry.url
          ? h('span', { className: 'dshss-start-tileUrl' }, entry.url)
          : null,
      )),
    );
  }

  return h(
    'div',
    { className: 'dshss-start', 'data-sidebar-suite': 'start' },
    h(
      'div',
      { className: 'dshss-start-inner' },
      h(
        'form',
        { className: 'dshss-start-search', onSubmit: submitSearch, role: 'search' },
        h(IconSearch, { size: 16 }),
        h('input', {
          type: 'text',
          value: query,
          placeholder: t('start.searchPlaceholder'),
          'aria-label': t('start.searchPlaceholder'),
          spellCheck: false,
          autoComplete: 'off',
          onChange: (event) => setQuery(event.target.value),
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
        'section',
        { className: 'dshss-start-section' },
        h('h3', { className: 'dshss-start-heading' }, t('start.openSection')),
        h(
          'div',
          { className: 'dshss-start-cards' },
          card({
            key: 'file',
            icon: IconFile,
            title: t('start.fileTitle'),
            description: t('start.fileDescription'),
            expanded: fileOpen,
            onOpen: () => {
              setFileFailure(undefined);
              setFileOpen((open) => !open);
            },
          }),
          fileOpen && h(
            'form',
            { className: 'dshss-start-path', onSubmit: submitPath },
            h('input', {
              type: 'text',
              value: filePath,
              placeholder: t('start.filePlaceholder'),
              'aria-label': t('start.filePlaceholder'),
              spellCheck: false,
              autoComplete: 'off',
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus: true,
              onChange: (event) => {
                setFilePath(event.target.value);
                setFileFailure(undefined);
              },
            }),
            h('button', { type: 'submit', className: 'dshss-start-open' }, t('start.openAction')),
          ),
          fileOpen && h(
            'p',
            { className: fileFailure === undefined ? 'dshss-start-hint' : 'dshss-start-hint dshss-start-failure' },
            fileFailure ?? t('start.fileHint'),
          ),
          card({
            key: 'browser',
            icon: IconGlobe,
            title: t('start.browserTitle'),
            description: t('start.browserDescription'),
            onOpen: focusAddress,
          }),
          card({
            key: 'history',
            icon: IconClock,
            title: t('start.historyTitle'),
            description: t('start.historyDescription'),
            onOpen: onOpenHistory,
          }),
        ),
      ),
      h(
        'section',
        { className: 'dshss-start-section' },
        h('h3', { className: 'dshss-start-heading' }, t('start.recentSection')),
        recentBody,
      ),
    ),
  );
}
