/** Tab body: a browser with a persistent per-tab stack and global history. */
import * as React from 'react';
import { createBrowserSession } from './BrowserController.js';
import { setTabTitle } from './titleStore.js';
import { HistoryDrawer } from './HistoryDrawer.js';
import { StartPage } from './StartPage.js';
import { BROWSER_KIND, HISTORY_KIND } from '../constants.js';
import { CSS } from '../styles.js';
import {
  IconBack,
  IconForward,
  IconReload,
  IconGo,
  IconHistory,
  IconExternal,
} from '../icons.js';

const h = React.createElement;

/**
 * @param {any} props - sidebar.right.pane.tab component props.
 * @returns {React.ReactElement} browser tab body.
 */
export function BrowserBody(props) {
  const tabInfo = props.useTabInfo();
  const tab = tabInfo.tab;
  const t = typeof props.t === 'function' ? props.t : (key) => key;
  const sessionId = props.sessionId;
  const initialUrl = tab.navigation && tab.navigation.params && typeof tab.navigation.params.url === 'string'
    ? tab.navigation.params.url
    : undefined;

  const tabRef = React.useRef(tab);
  tabRef.current = tab;
  const propsRef = React.useRef(props);
  propsRef.current = props;

  const [session] = React.useState(() => createBrowserSession({
    tabId: tab.id,
    sessionId,
    initialUrl,
    getWorkspaces: () => propsRef.current.getWorkspaces?.(),
    openInNewTab: (url) => {
      try {
        tabRef.current.actions.openTab(BROWSER_KIND, { params: { url }, revealIfOpened: false });
      } catch {
        // ignore
      }
    },
    onTitle: (title) => setTabTitle(sessionId, tab.id, title),
  }));

  const [state, setState] = React.useState(() => session.getState());
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const containerRef = React.useRef(null);
  const addressRef = React.useRef(null);
  const currentUrl = state.entries[state.index] ? state.entries[state.index].url : '';
  const [draft, setDraft] = React.useState(() => {
    const initial = session.getState();
    return initial.entries[initial.index] ? initial.entries[initial.index].url : '';
  });

  React.useEffect(() => {
    const unsubscribe = session.subscribe(setState);
    setState(session.getState());
    const el = containerRef.current;
    if (el) session.attach(el, initialUrl);
    return () => {
      unsubscribe();
      session.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  React.useEffect(() => {
    setDraft(currentUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.addressRevision]);

  React.useEffect(() => {
    setTabTitle(sessionId, tab.id, state.title);
  }, [state.title, sessionId, tab.id]);

  const canBack = state.index > 0;
  const canForward = state.index < state.entries.length - 1;
  const errorText = state.error === undefined
    ? undefined
    : state.error.code !== undefined
      ? t('browser.loadFailedDetail', { code: String(state.error.code), description: String(state.error.description ?? '') })
      : t('browser.loadFailed');

  const root = h(
    'div',
    { className: 'dshss-root', 'data-sidebar-suite': 'browser' },
    h('style', null, CSS),
    h(
      'form',
      {
        className: 'dshss-toolbar',
        onSubmit: (event) => {
          event.preventDefault();
          session.loadInput(draft);
        },
      },
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('browser.back'),
          'aria-label': t('browser.back'),
          disabled: !canBack,
          onClick: () => session.back(),
        },
        h(IconBack, { size: 16 }),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('browser.forward'),
          'aria-label': t('browser.forward'),
          disabled: !canForward,
          onClick: () => session.forward(),
        },
        h(IconForward, { size: 16 }),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('browser.reload'),
          'aria-label': t('browser.reload'),
          disabled: currentUrl === '',
          onClick: () => session.reload(),
        },
        h(IconReload, { size: 16 }),
      ),
      h(
        'div',
        { className: 'dshss-addressBox' },
        h('input', {
          ref: addressRef,
          className: 'dshss-address',
          type: 'text',
          value: draft,
          placeholder: t('browser.addressPlaceholder'),
          'aria-label': t('browser.addressPlaceholder'),
          spellCheck: false,
          autoComplete: 'off',
          onChange: (event) => setDraft(event.target.value),
        }),
        h(
          'button',
          {
            type: 'submit',
            className: 'dshss-tool',
            title: t('browser.go'),
            'aria-label': t('browser.go'),
          },
          h(IconGo, { size: 16 }),
        ),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('browser.history'),
          'aria-label': t('browser.history'),
          'aria-pressed': historyOpen,
          onClick: () => setHistoryOpen((open) => !open),
        },
        h(IconHistory, { size: 16 }),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-tool',
          title: t('browser.external'),
          'aria-label': t('browser.external'),
          disabled: currentUrl === '',
          onClick: () => {
            try {
              window.open(currentUrl, '_blank', 'noopener,noreferrer');
            } catch {
              // ignore
            }
          },
        },
        h(IconExternal, { size: 16 }),
      ),
    ),
    state.addressFailure !== undefined && h(
      'div',
      { className: 'dshss-banner', role: 'alert' },
      t(`browser.error.${state.addressFailure}`),
    ),
    errorText !== undefined && h('div', { className: 'dshss-banner', role: 'status' }, errorText),
    state.addressUnknown && h('div', { className: 'dshss-banner dshss-banner-info', role: 'status' }, t('browser.addressChanged')),
    h(
      'div',
      { className: 'dshss-content' },
      h('div', { className: 'dshss-viewport', ref: containerRef }),
      currentUrl === '' && !state.loading && h(StartPage, {
        t,
        sessionId,
        session,
        focusAddress: () => {
          const input = addressRef.current;
          if (input) {
            input.focus();
            input.select();
          }
        },
        onOpenHistory: () => {
          try {
            tabRef.current.actions.openTab(HISTORY_KIND, { revealIfOpened: true });
          } catch {
            // ignore
          }
        },
        onOpenResource: (address) => {
          tabRef.current.actions.openResource(address, { revealIfOpened: true });
        },
      }),
      currentUrl !== '' && state.loading && h('div', { className: 'dshss-placeholder' }, t('browser.loading')),
    ),
    historyOpen && h(HistoryDrawer, {
      t,
      onClose: () => setHistoryOpen(false),
      onPick: (url) => {
        setHistoryOpen(false);
        session.openHistoryUrl(url);
      },
      onOpenAll: () => {
        setHistoryOpen(false);
        try {
          tabRef.current.actions.openTab(HISTORY_KIND, { revealIfOpened: true });
        } catch {
          // ignore
        }
      },
    }),
  );

  return root;
}
