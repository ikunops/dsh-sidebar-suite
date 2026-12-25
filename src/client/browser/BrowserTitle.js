/** Browser tab chip title, showing the live page title when known. */
import * as React from 'react';
import { getTabTitle, subscribeTitles } from './titleStore.js';
import { IconGlobe } from '../icons.js';

const h = React.createElement;

/**
 * @param {string | undefined} sessionId - owning session.
 * @param {string} tabId - tab id.
 * @returns {string | undefined} live title override.
 */
function useLiveTitle(sessionId, tabId) {
  const subscribe = React.useCallback((listener) => subscribeTitles(listener), []);
  const getSnapshot = React.useCallback(() => getTabTitle(sessionId, tabId), [sessionId, tabId]);
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * @param {any} props - sidebar.right.pane.tab.title props.
 * @returns {React.ReactElement} title chip.
 */
export function BrowserTitle(props) {
  const tabInfo = props.useTabInfo();
  const tab = tabInfo.tab;
  const t = typeof props.t === 'function' ? props.t : (key) => key;
  const live = useLiveTitle(props.sessionId, tab.id);
  const title = live || tab.title || t('browser.tabTitle');
  return h(
    'span',
    { className: 'dshss-title' },
    h('style', null, '.dshss-title{display:inline-flex;align-items:center;gap:5px;min-width:0}.dshss-title-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'),
    h(IconGlobe, { size: 14 }),
    h('span', { className: 'dshss-title-text' }, title),
  );
}
