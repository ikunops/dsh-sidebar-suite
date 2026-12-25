/**
 * Session file resource addresses (`dsh-resource://file/session/<id>/<path>`).
 * Mirrors the encoding used by `@deepseek-ai/dsh-util-workspace-path`.
 */

/**
 * @param {string} segment - one path segment or id.
 * @returns {string} encoded segment, keeping `:` readable for Windows drives.
 */
function encodeSegment(segment) {
  return encodeURIComponent(segment).replace(/%3A/gi, ':');
}

/**
 * Build a session-scoped file resource address.
 * @param {string} sessionId - owning session id.
 * @param {string} path - workspace path, absolute or relative.
 * @returns {string} `dsh-resource://file/session/...` address.
 */
export function sessionFileAddress(sessionId, path) {
  const normalized = String(path).replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  const segments = normalized.split('/').map(encodeSegment).join('/');
  return `dsh-resource://file/session/${encodeSegment(sessionId)}/${segments}`;
}

/**
 * Build an address that names a file by its absolute path, independent of any
 * Session's workspace. Mirrors the product's `absoluteFileAddress`: a UNC path
 * keeps one empty first segment, a drive letter stays literal.
 * @param {string} path - absolute path, `/` or `\` separated.
 * @returns {string} `dsh-resource://file/absolute/...` address.
 */
export function absoluteFileAddress(path) {
  const normalized = String(path).replace(/\\/g, '/');
  const unc = normalized.startsWith('//');
  const absolute = normalized.replace(/^\/+/, '');
  const segments = absolute.split('/').map(encodeSegment).join('/');
  return `dsh-resource://file/absolute/${unc ? '/' : ''}${segments}`;
}

/**
 * Name one typed path the way its own syntax asks for: a drive letter or a UNC
 * path is absolute, anything else is resolved against the Session's workspace.
 * @param {string} sessionId - owning session id.
 * @param {string} path - path as typed by the user.
 * @returns {string} a `dsh-resource://file/...` address.
 */
export function fileAddressFor(sessionId, path) {
  const normalized = String(path).replace(/\\/g, '/');
  if (/^[A-Za-z]:\//.test(normalized) || normalized.startsWith('//')) {
    return absoluteFileAddress(normalized);
  }
  return sessionFileAddress(sessionId, normalized);
}

/**
 * Parse a session-scoped file resource address.
 * @param {string} address - resource address.
 * @returns {{sessionId: string, path: string} | undefined} decoded parts, or undefined.
 */
export function parseSessionFileAddress(address) {
  const prefix = 'dsh-resource://file/session/';
  if (typeof address !== 'string' || !address.startsWith(prefix)) return undefined;
  const rest = address.slice(prefix.length).replace(/[?#].*$/, '');
  const slash = rest.indexOf('/');
  if (slash < 0) return undefined;
  try {
    const sessionId = decodeURIComponent(rest.slice(0, slash));
    const path = rest.slice(slash + 1).split('/').map(decodeURIComponent).join('/');
    if (sessionId === '' || path === '') return undefined;
    return { sessionId, path };
  } catch {
    return undefined;
  }
}

/**
 * Normalize a path string containing `.` and `..` segments.
 * @param {string} input - path with forward slashes.
 * @returns {string} normalized path.
 */
export function normalizePath(input) {
  const parts = String(input).split('/');
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const segment = parts[i];
    if (segment === '' || segment === '.') {
      if (i === 0 && parts[0] === '') out.push('');
      continue;
    }
    if (segment === '..') {
      if (out.length > 1 || (out.length === 1 && out[0] !== '' && !/^[A-Za-z]:$/.test(out[0]))) out.pop();
      continue;
    }
    out.push(segment);
  }
  return out.join('/');
}
