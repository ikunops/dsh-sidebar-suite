/** Full-size history page: every recorded visit, searchable and re-openable. */
import * as React from 'react';
import { fetchHistory, removeVisit, clearHistory } from '../browser/historyClient.js';
import { formatRelative } from '../format.js';
import { BROWSER_KIND, GUIDE_KIND } from '../constants.js';
import { CSS } from '../styles.js';
import { IconBack, IconRefresh, IconTrash, IconClock, IconSearch, IconExternal, IconGo } from '../icons.js';

const h = React.createElement;

/** Milliseconds between the last keystroke and the server query. */
const SEARCH_DELAY = 250;

/**
 * @param {any} props - sidebar.right.pane.tab component props.
 * @returns {React.ReactElement} history page.
 */
export function HistoryPage(props) {
  const t = typeof props.t === 'function' ? props.t : (key) => key;
  const tabInfo = props.useTabInfo();
  const tab = tabInfo.tab;
  const [entries, setEntries] = React.useState([]);
  const [status, setStatus] = React.useState('loading');
  const [total, setTotal] = React.useState(0);
  const [query, setQuery] = React.useState('');
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState(undefined);

  const load = React.useCallback((text) => {
    let alive = true;
    setStatus((previous) => (previous === 'ready' ? 'refreshing' : 'loading'));
    fetchHistory(text)
      .then((data) => {
        if (!alive) return;
        setEntries(Array.isArray(data.entries) ? data.entries : []);
        setTotal(typeof data.total === 'number' ? data.total : 0);
        setStatus('ready');
      })
      .catch(() => {
        if (alive) setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => load(query), SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [query, load]);

  React.useEffect(() => {
    if (copiedId === undefined) return undefined;
    const timer = setTimeout(() => setCopiedId(undefined), 1500);
    return () => clearTimeout(timer);
  }, [copiedId]);

  React.useEffect(() => {
    if (!confirmClear) return undefined;
    const timer = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  const openUrl = React.useCallback((url) => {
    try {
      tab.actions.openTab(BROWSER_KIND, { params: { url }, revealIfOpened: true });
    } catch {
      // A closed sidebar cannot mint a tab; the URL is still copyable from the row.
    }
  }, [tab]);

  const copyUrl = React.useCallback((entry) => {
    const write = navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(entry.url)
      : Promise.reject(new Error('clipboard'));
    write.then(() => setCopiedId(entry.id), () => setCopiedId(undefined));
  }, []);

  const backToStart = React.useCallback(() => {
    try {
      tab.actions.openTab(GUIDE_KIND, { replaceTab: true });
      tab.actions.close();
    } catch {
      // A closed sidebar cannot mint a tab.
    }
  }, [tab]);

  const rows = entries.map((entry) => h(
    'li',
    { key: entry.id, className: 'dshss-page-row' },
    h(
      'button',
      { type: 'button', className: 'dshss-page-open', title: entry.url, onClick: () => openUrl(entry.url) },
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
      'div',
      { className: 'dshss-page-actions' },
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t(copiedId === entry.id ? 'history.copied' : 'history.copyUrl'),
          'aria-label': t('history.copyUrl'),
          onClick: () => copyUrl(entry),
        },
        h(IconGo, { size: 14 }),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('history.open'),
          'aria-label': t('history.open'),
          onClick: () => openUrl(entry.url),
        },
        h(IconExternal, { size: 14 }),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('history.remove'),
          'aria-label': t('history.remove'),
          onClick: () => {
            removeVisit(entry.id)
              .then(() => {
                setEntries((previous) => previous.filter((item) => item.id !== entry.id));
                setTotal((previous) => Math.max(0, previous - 1));
              })
              .catch(() => {});
          },
        },
        h(IconTrash, { size: 14 }),
      ),
    ),
  ));

  let body;
  if (status === 'loading' && entries.length === 0) {
    body = h('div', { className: 'dshss-page-empty' }, '…');
  } else if (status === 'error' && entries.length === 0) {
    body = h('div', { className: 'dshss-page-empty' }, t('browser.historyError'));
  } else if (entries.length === 0) {
    body = h('div', { className: 'dshss-page-empty' }, query.trim() === '' ? t('browser.historyEmpty') : t('history.noResults'));
  } else {
    body = h('ul', { className: 'dshss-page-list' }, rows);
  }

  return h(
    'div',
    { className: 'dshss-page', 'data-sidebar-suite': 'history' },
    h('style', null, CSS),
    h(
      'div',
      { className: 'dshss-page-head' },
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('history.back'),
          'aria-label': t('history.back'),
          onClick: backToStart,
        },
        h(IconBack, { size: 14 }),
      ),
      h(IconClock, { size: 14 }),
      h('span', { className: 'dshss-page-title' }, t('history.heading')),
      h('span', { className: 'dshss-entry-meta' }, t('history.count', { count: String(total) })),
      h('span', { className: 'dshss-spacer' }),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('browser.historyRefresh'),
          'aria-label': t('browser.historyRefresh'),
          onClick: () => load(query),
        },
        h(IconRefresh, { size: 14 }),
      ),
      h(
        'button',
        {
          type: 'button',
          className: confirmClear ? 'dshss-btn dshss-btn-danger' : 'dshss-tool',
          title: t('history.clear'),
          'aria-label': t('history.clear'),
          disabled: total === 0,
          onClick: () => {
            if (!confirmClear) {
              setConfirmClear(true);
              return;
            }
            setConfirmClear(false);
            clearHistory()
              .then(() => {
                setEntries([]);
                setTotal(0);
              })
              .catch(() => setStatus('error'));
          },
        },
        confirmClear ? t('history.clearConfirm') : h(IconTrash, { size: 14 }),
      ),
    ),
    h(
      'div',
      { className: 'dshss-page-search' },
      h(IconSearch, { size: 14 }),
      h('input', {
        type: 'search',
        value: query,
        placeholder: t('history.searchPlaceholder'),
        'aria-label': t('history.searchPlaceholder'),
        spellCheck: false,
        onChange: (event) => setQuery(event.target.value),
      }),
    ),
    body,
  );
}
