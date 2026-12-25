/**
 * Local image resolution for the document preview.
 *
 * Behavior is copied from the built-in preview so a relative image in a Markdown
 * file resolves to the same `api/file` URL it would under the product renderer;
 * the Harness Client packages themselves must not be imported (their internals
 * change without notice), so the three small predicates live here.
 */

/** @param {string} path - candidate path. @returns {boolean} true for `D:/…` or a UNC path. */
function isWindowsStylePath(path) {
  return /^[A-Za-z]:[/\\]/u.test(path) || path.startsWith('\\\\');
}

/** @param {string} path - candidate path. @returns {boolean} true for `/…`, `D:/…`, or `\\\\…`. */
export function isAbsoluteWorkspacePath(path) {
  return path.startsWith('/') || isWindowsStylePath(path);
}

/**
 * Split a path into its directory (with trailing separator) and name.
 * @param {string} path - absolute path.
 * @returns {{directory: string, name: string}} parts.
 */
export function pathPartsOf(path) {
  const trimmed = path.replace(/[/\\]+$/u, '');
  if (trimmed === '') return { directory: '', name: path };
  const cut = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1;
  return { directory: trimmed.slice(0, cut), name: trimmed.slice(cut) };
}

/**
 * Build the URL the app serves one workspace file from.
 * @param {string} base - document base URI.
 * @param {string} path - absolute file path.
 * @returns {string | undefined} the media URL, or undefined when the app cannot serve it.
 */
export function fileMediaUrl(base, path) {
  if (!/^https?:/u.test(base) && !base.startsWith('dsh-app://app/')
    || !isAbsoluteWorkspacePath(path) || /^[/\\]{2}/u.test(path)
    || /[\u0000-\u001f\u007f]/u.test(path)) return undefined;
  return new URL(`api/file?path=${encodeURIComponent(path)}`, base).href;
}

/**
 * Resolve one Markdown image destination beside the document that holds it.
 * @param {string} base - document base URI.
 * @param {string | undefined} documentPath - absolute path of the Markdown file.
 * @param {string} destination - `src` as written in the document.
 * @returns {string | undefined} the resolvable URL, or undefined to leave the source as written.
 */
export function markdownImageUrl(base, documentPath, destination) {
  const suffix = destination.search(/[?#]/u);
  let path;
  try {
    path = decodeURIComponent(suffix === -1 ? destination : destination.slice(0, suffix));
  } catch {
    // A malformed percent sequence names no file; keeping the raw source is the only honest option.
    return undefined;
  }
  if (path.length === 0) return undefined;
  if (!/^[a-z]:[/\\]/iu.test(path) && /^[a-z][a-z\d+.-]*:/iu.test(path)) return undefined;
  if (!isAbsoluteWorkspacePath(path)) {
    if (documentPath === undefined) return undefined;
    path = pathPartsOf(documentPath).directory + path;
  }
  return fileMediaUrl(base, path);
}
