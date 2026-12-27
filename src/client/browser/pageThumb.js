/**
 * Live page preview capture for the desktop webview: after a page settles, a
 * downscaled JPEG snapshot is attached to its history entry, so the start page
 * and the guide's recent tiles can show what the page looks like.
 *
 * The webview only exposes `capturePage()` — a full-size PNG data URL. The
 * downscale to 480×300 (the size the host serves to tiles) happens on a canvas
 * here, which also converts to JPEG so the history file stays small. Every
 * step is best-effort: any failure simply leaves the tile on its favicon.
 */
import { parseBrowserAddress } from '../../shared/url.js';
import { recordPreview } from './historyClient.js';

/** Thumbnail the host stores and tiles render. */
export const THUMB_WIDTH = 480;
export const THUMB_HEIGHT = 300;

/** JPEG quality used for the stored preview. */
const THUMB_QUALITY = 0.74;

/** Wait after `did-stop-loading` before capturing, so images and fonts land. */
const SETTLE_DELAY_MS = 1500;

/** A repeated capture of the same page within this window is skipped. */
export const SAME_PAGE_RETRY_MS = 30 * 60 * 1000;

/** Last capture outcome per address, shared by every browser tab. */
const lastCapture = new Map();

/**
 * Convert a full-size PNG data URL into the stored 480×300 JPEG data URL.
 * @param {string} pngDataUrl - `capturePage()` output.
 * @returns {Promise<string|undefined>} JPEG data URL, or undefined on failure.
 */
export async function shrinkToThumb(pngDataUrl) {
  if (typeof document === 'undefined') return undefined;
  const image = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('image-decode-failed'));
    el.src = pngDataUrl;
  });
  const width = THUMB_WIDTH;
  const height = Math.max(1, Math.round((image.naturalHeight / Math.max(1, image.naturalWidth)) * width));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  context.drawImage(image, 0, 0, width, height);
  const jpeg = canvas.toDataURL('image/jpeg', THUMB_QUALITY);
  if (typeof jpeg !== 'string' || !jpeg.startsWith('data:image/jpeg;base64,')) return undefined;
  return jpeg;
}

/**
 * Capture and record a preview for the page currently shown in a webview.
 * Decisions (already captured recently, non-http(s), invisible) are resolved
 * synchronously; the capture itself runs in the background.
 * @param {HTMLElement} el - the `<webview>` element.
 * @param {string} url - committed page address.
 * @returns {boolean} whether a capture was started.
 */
export function capturePagePreview(el, url) {
  if (typeof el?.capturePage !== 'function') return false;
  let parsed;
  let origin;
  try {
    origin = window.location.origin;
  } catch {
    origin = undefined;
  }
  try {
    parsed = parseBrowserAddress(url, origin);
  } catch {
    return false;
  }
  if (!parsed.ok) return false;
  const href = parsed.target.url;
  const previous = lastCapture.get(href);
  const now = Date.now();
  if (previous !== undefined && now - previous < SAME_PAGE_RETRY_MS) return false;
  // An unmounted (display:none) webview would capture a blank frame.
  if (el.clientWidth === 0 || el.clientHeight === 0) return false;
  lastCapture.set(href, now);
  void (async () => {
    try {
      const png = await el.capturePage();
      const dataUrl = typeof png?.toDataURL === 'function' ? png.toDataURL() : undefined;
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return;
      const jpeg = await shrinkToThumb(dataUrl);
      if (jpeg === undefined) return;
      await recordPreview({ url: href, preview: jpeg });
    } catch {
      // Best-effort: a failed capture leaves the tile on its favicon.
    }
  })();
  return true;
}

/**
 * Schedule a preview capture for the page a webview just finished loading.
 * @param {HTMLElement} el - the `<webview>` element.
 * @param {string|undefined} url - committed page address, when known.
 */
export function schedulePreviewCapture(el, url) {
  if (typeof url !== 'string' || url === '') return;
  setTimeout(() => {
    if (el.isConnected) capturePagePreview(el, url);
  }, SETTLE_DELAY_MS);
}
