/**
 * History API client (relative URLs; works on dsh-app://app and http origins).
 */
import { HISTORY_API } from '../constants.js';

/**
 * @param {string} url - request URL.
 * @param {RequestInit} init - fetch options.
 * @returns {Promise<any>} parsed successful payload.
 */
async function requestJson(url, init) {
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init });
  let data;
  try {
    data = await response.json();
  } catch {
    data = undefined;
  }
  if (!response.ok || !data || data.ok !== true) {
    const code = data && typeof data.error === 'string' ? data.error : `http-${response.status}`;
    const error = new Error(code);
    error.code = code;
    throw error;
  }
  return data;
}

/**
 * @param {string} [query] - optional search text.
 * @returns {Promise<{ok: true, entries: any[], total: number}>} history page.
 */
export function fetchHistory(query = '') {
  const q = String(query ?? '').trim();
  const url = q === '' ? HISTORY_API : `${HISTORY_API}?q=${encodeURIComponent(q)}`;
  return requestJson(url, { method: 'GET', headers: { accept: 'application/json' } });
}

/**
 * @param {{url: string, title?: string, sessionId?: string}} entry - visited page.
 * @returns {Promise<{ok: true, entry: any}>} recorded entry.
 */
export function recordVisit(entry) {
  return requestJson(`${HISTORY_API}/visit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: entry.url, title: entry.title, sessionId: entry.sessionId }),
  });
}

/**
 * @param {{url: string, favicon: string}} entry - page plus its favicon URL.
 * @returns {Promise<{ok: true, updated: boolean}>} attachment result.
 */
export function recordFavicon(entry) {
  return requestJson(`${HISTORY_API}/favicon`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: entry.url, favicon: entry.favicon }),
  });
}

/**
 * @param {{url: string, preview: string}} entry - page plus its preview data URL.
 * @returns {Promise<{ok: true, updated: boolean}>} attachment result.
 */
export function recordPreview(entry) {
  return requestJson(`${HISTORY_API}/preview`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: entry.url, preview: entry.preview }),
  });
}

/**
 * Ask the host to render previews for addresses whose tiles lack one.
 * The captures run in the background; the response only reports scheduling.
 * @param {string[]} urls - addresses to capture, most recent first.
 * @returns {Promise<{ok: true, available: boolean, queued: number}>} schedule result.
 */
export function requestPreviews(urls) {
  return requestJson(`${HISTORY_API}/preview/capture`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ urls }),
  });
}

/**
 * @param {string} id - entry id.
 * @returns {Promise<{ok: true, removed: boolean}>} removal result.
 */
export function removeVisit(id) {
  return requestJson(`${HISTORY_API}/remove`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id }),
  });
}

/**
 * @returns {Promise<{ok: true}>} clear result.
 */
export function clearHistory() {
  return requestJson(`${HISTORY_API}/clear`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
}
