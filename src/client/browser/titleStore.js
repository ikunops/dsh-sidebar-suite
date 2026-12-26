/** Per-tab browser titles shared between the tab body and its chip title. */

const titles = new Map();
const listeners = new Set();

/**
 * @param {string} sessionId - owning session.
 * @param {string} tabId - tab id.
 * @returns {string} map key.
 */
function keyOf(sessionId, tabId) {
  return `${sessionId}\u0000${tabId}`;
}

/**
 * @param {string} sessionId - owning session.
 * @param {string} tabId - tab id.
 * @param {string} title - page title; empty clears the override.
 */
export function setTabTitle(sessionId, tabId, title) {
  const key = keyOf(sessionId, tabId);
  const next = typeof title === 'string' && title !== '' ? title : undefined;
  if (titles.get(key) === next) return;
  if (next === undefined) titles.delete(key);
  else titles.set(key, next);
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch (error) {
      console.error('[dsh-sidebar-browser-suite] title listener failed:', error);
    }
  }
}

/**
 * @param {string} sessionId - owning session.
 * @param {string} tabId - tab id.
 * @returns {string | undefined} current title override.
 */
export function getTabTitle(sessionId, tabId) {
  return titles.get(keyOf(sessionId, tabId));
}

/**
 * @param {() => void} listener - change callback.
 * @returns {() => void} unsubscribe.
 */
export function subscribeTitles(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
