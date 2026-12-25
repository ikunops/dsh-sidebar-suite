/** Recent-history dropdown rendered inside the browser toolbar. */
import * as React from 'react';
import { fetchHistory, removeVisit } from './historyClient.js';
import { formatRelative } from '../format.js';
import { IconClose, IconRefresh, IconTrash, IconClock } from '../icons.js';

const h = React.createElement;

/**
 * @param {{ t: (key: string, params?: Record<string, string>) => string,
 *   onPick: (url: string) => void, onOpenAll: () => void, onClose: () => void }} props - drawer wiring.
 * @returns {React.ReactElement} history dropdown.
 */
export function HistoryDrawer({ t, onPick, onOpenAll, onClose }) {
  const [entries, setEntries] = React.useState([]);
  const [status, setStatus] = React.useState('loading');
  const [query, setQuery] = React.useState('');

  const load = React.useCallback(() => {
    let alive = true;
    setStatus('loading');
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

  React.useEffect(() => load(), [load]);

  const q = query.trim().toLowerCase();
  const shown = (q === ''
    ? entries
    : entries.filter((entry) => (entry.title ?? '').toLowerCase().includes(q) || entry.url.toLowerCase().includes(q))
  ).slice(0, 30);

  const remove = (event, id) => {
    event.stopPropagation();
    removeVisit(id)
      .then(() => setEntries((prev) => prev.filter((entry) => entry.id !== id)))
      .catch(() => {});
  };

  const rows = shown.map((entry) => h(
    'li',
    { key: entry.id, className: 'dshss-drawer-row' },
    h(
      'button',
      {
        type: 'button',
        className: 'dshss-drawer-open',
        title: entry.url,
        onClick: () => onPick(entry.url),
      },
      h('span', { className: 'dshss-entry-title' }, entry.title || entry.url),
      h('span', { className: 'dshss-entry-url' }, entry.url),
      h(
        'span',
        { className: 'dshss-entry-meta' },
        formatRelative(entry.lastVisitedAt, t),
        entry.visitCount > 1 ? ` · ${t('history.visits', { count: String(entry.visitCount) })}` : '',
      ),
    ),
    h(
      'button',
      {
        type: 'button',
        className: 'dshss-tool dshss-history-remove',
        title: t('history.remove'),
        'aria-label': t('history.remove'),
        onClick: (event) => remove(event, entry.id),
      },
      h(IconTrash, { size: 14 }),
    ),
  ));

  let body;
  if (status === 'loading' && entries.length === 0) {
    body = h('div', { className: 'dshss-drawer-empty' }, '…');
  } else if (status === 'error' && entries.length === 0) {
    body = h('div', { className: 'dshss-drawer-empty' }, t('browser.historyError'));
  } else if (shown.length === 0) {
    body = h('div', { className: 'dshss-drawer-empty' }, q === '' ? t('browser.historyEmpty') : t('history.noResults'));
  } else {
    body = h('ul', { className: 'dshss-drawer-list' }, rows);
  }

  return h(
    'div',
    { className: 'dshss-history-drawer', role: 'dialog', 'aria-label': t('browser.historyTitle') },
    h(
      'div',
      { className: 'dshss-drawer-head' },
      h(IconClock, { size: 14 }),
      h('span', { className: 'dshss-drawer-title' }, t('browser.historyTitle')),
      h(
        'button',
        { type: 'button', className: 'dshss-tool', title: t('browser.historyRefresh'), 'aria-label': t('browser.historyRefresh'), onClick: load },
        h(IconRefresh, { size: 14 }),
      ),
      h(
        'button',
        { type: 'button', className: 'dshss-tool', title: t('toc.close'), 'aria-label': t('toc.close'), onClick: onClose },
        h(IconClose, { size: 14 }),
      ),
    ),
    h(
      'div',
      { className: 'dshss-drawer-search' },
      h('input', {
        type: 'search',
        value: query,
        placeholder: t('history.searchPlaceholder'),
        'aria-label': t('history.searchPlaceholder'),
        onChange: (event) => setQuery(event.target.value),
      }),
    ),
    body,
    h(
      'div',
      { className: 'dshss-drawer-foot' },
      h('span', { className: 'dshss-entry-meta' }, t('history.count', { count: String(entries.length) })),
      h(
        'button',
        { type: 'button', className: 'dshss-link-btn', onClick: onOpenAll },
        t('browser.historyOpenAll'),
      ),
    ),
  );
}
