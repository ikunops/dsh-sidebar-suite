/**
 * Browser address parsing, mirrored from the built-in sidebar browser so the
 * replacement browser accepts and refuses exactly the same addresses.
 */

/** Maximum accepted address length. */
export const MAX_BROWSER_URL_LENGTH = 16 * 1024;

/**
 * @typedef {Object} BrowserTarget
 * @property {'http' | 'https'} kind - URL scheme without the colon.
 * @property {string} url - normalized href.
 * @property {string} title - initial title derived from the hostname.
 */

/**
 * @typedef {'empty' | 'invalid' | 'credentials' | 'protocol' | 'application-origin'} BrowserAddressFailure
 */

/**
 * @typedef {{ok: true, target: BrowserTarget} | {ok: false, reason: BrowserAddressFailure}} BrowserAddressResult
 */

/**
 * Parse a typed address into a navigable http(s) target.
 * @param {string} input - text from the address bar.
 * @param {string} [applicationOrigin] - origin that must not be loaded in the sidebar browser.
 * @returns {BrowserAddressResult} parsed target or refusal reason.
 */
export function parseBrowserAddress(input, applicationOrigin) {
  const trimmed = String(input ?? '').trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  if (trimmed.length > MAX_BROWSER_URL_LENGTH) return { ok: false, reason: 'invalid' };
  const explicitScheme = /^[A-Za-z][A-Za-z\d+.-]*:(?!\d+(?:[/?#]|$))/u.test(trimmed);
  const candidate = explicitScheme ? trimmed : `https://${trimmed}`;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (url.username !== '' || url.password !== '') return { ok: false, reason: 'credentials' };
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, reason: 'protocol' };
  if (typeof applicationOrigin === 'string' && applicationOrigin !== '' && applicationOrigin !== 'null') {
    try {
      if (url.origin === new URL(applicationOrigin).origin) return { ok: false, reason: 'application-origin' };
    } catch {
      // An unparsable origin simply cannot match a valid http(s) URL origin.
    }
  }
  return {
    ok: true,
    target: {
      kind: url.protocol === 'https:' ? 'https' : 'http',
      url: url.href,
      title: url.hostname,
    },
  };
}

/**
 * Best-effort display title for a URL.
 * @param {string} url - http(s) URL.
 * @returns {string} hostname or the original string.
 */
export function titleFromUrl(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return String(url);
  }
}
