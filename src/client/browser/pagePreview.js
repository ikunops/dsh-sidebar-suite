/**
 * Tile preview for recent-page buttons: a favicon when one is known, the
 * origin's default icon when the page is an http(s) one, and a letter or a
 * file mark when neither exists. Kept in one module so the browser start page
 * and the guide's new-tab page render tiles identically.
 *
 * The `<img>` degrades gracefully: if a favicon fails to load (offline host,
 * blocked request), `onError` swaps the tile to the letter fallback, so the
 * grid never shows broken-image placeholders.
 */
import * as React from 'react';
import { IconFile, IconGlobe } from '../icons.js';

const h = React.createElement;

/**
 * The icon an http(s) origin almost always serves.
 * @param {string} url - page address.
 * @returns {string|undefined} icon URL for the page, when guessable.
 */
export function faviconFor(url) {
  if (typeof url !== 'string' || url === '') return undefined;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || parsed.hostname === '') {
    return undefined;
  }
  return `${parsed.protocol}//${parsed.host}/favicon.ico`;
}

/**
 * @param {string|undefined} url - page address.
 * @returns {string|undefined} first host letter, uppercased.
 */
function letterFor(url) {
  if (typeof url !== 'string' || url === '') return undefined;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  const match = /[a-z0-9]/i.exec(parsed.hostname);
  return match === null ? undefined : match[0].toUpperCase();
}

/** Shape of an acceptable preview data URL (only what the host stores). */
const PREVIEW_PATTERN = /^data:image\/(jpeg|png|webp);base64,/;

/**
 * @param {{ url: string, favicon?: string, preview?: string }} props - page
 *   address plus the favicon and preview image the host recorded, when there
 *   are any.
 * @returns {React.ReactElement} the tile preview.
 */
export function TilePreview(props) {
  const recorded = typeof props.favicon === 'string' && /^https?:\/\//i.test(props.favicon)
    ? props.favicon
    : undefined;
  const known = recorded ?? faviconFor(props.url);
  const preview = typeof props.preview === 'string' && PREVIEW_PATTERN.test(props.preview)
    ? props.preview
    : undefined;
  // Call sites key this element by url, so a different page remounts and
  // retries its own icon instead of inheriting this instance's failure state.
  const [failed, setFailed] = React.useState(false);
  const [previewFailed, setPreviewFailed] = React.useState(false);

  let body;
  if (preview !== undefined && !previewFailed) {
    body = h('img', {
      className: 'dshss-start-thumb',
      src: preview,
      alt: '',
      loading: 'lazy',
      draggable: false,
      onError: () => setPreviewFailed(true),
    });
  } else if (known !== undefined && !failed) {
    body = h('img', {
      className: 'dshss-start-favicon',
      src: known,
      alt: '',
      loading: 'lazy',
      draggable: false,
      onError: () => setFailed(true),
    });
  } else if (typeof props.url === 'string' && props.url.startsWith('dsh-resource:')) {
    body = h(IconFile, { size: 26 });
  } else {
    const letter = letterFor(props.url);
    body = letter === undefined
      ? h(IconGlobe, { size: 26 })
      : h('span', { className: 'dshss-start-favLetter', 'aria-hidden': 'true' }, letter);
  }

  return h('span', { className: 'dshss-start-shot' }, h('span', { className: 'dshss-start-favBox' }, body));
}
