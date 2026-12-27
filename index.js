/**
 * Host half of dsh-sidebar-browser-suite.
 *
 * Owns the durable browsing history shared by every session and both browser
 * engines (Desktop webview and Web iframe). The history is a small JSON file
 * under the DSH home directory, served over the authenticated webServer at
 * `/dsh-sidebar-browser-suite/history`.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { createThumbnailer } from './thumbnailer.js';

/**
 * Route prefix registered on the DSH webServer. Kept outside `/api`, which the connection layer claims
 * with one authenticated prefix route — a route nested there answers 401 before it is ever reached.
 */
export const PREFIX = '/dsh-sidebar-browser-suite';

/** Upper bound on retained history entries. */
export const MAX_ENTRIES = 500;

/** Upper bound on a stored URL length. */
export const MAX_URL_LENGTH = 16 * 1024;

/** Upper bound on a stored page title length. */
export const MAX_TITLE_LENGTH = 500;

/** Upper bound on a stored favicon URL length. */
export const MAX_FAVICON_LENGTH = 2048;

/** Upper bound on a stored preview data URL (a 480×300 JPEG is ~8–40KB of base64). */
export const MAX_PREVIEW_LENGTH = 256 * 1024;

/** Upper bound on an accepted JSON body for the preview upload route. */
export const MAX_PREVIEW_BODY_BYTES = 400 * 1024;

/** Previews older than this are refreshed on the next capture request. */
export const PREVIEW_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Only the most recent entries keep their preview image in the history file. */
export const PREVIEW_KEEP = 80;

/** Upper bound on an accepted JSON request body. */
export const MAX_BODY_BYTES = 64 * 1024;

/** Accepted methods per history action. */
const ROUTES = new Map([
  ['GET /history', 'list'],
  ['POST /history/visit', 'visit'],
  ['POST /history/favicon', 'favicon'],
  ['POST /history/preview', 'preview'],
  ['POST /history/preview/capture', 'previewCapture'],
  ['POST /history/remove', 'remove'],
  ['POST /history/clear', 'clear'],
]);

/**
 * Normalize an address to a comparable http(s) URL.
 * @param {unknown} raw - candidate address.
 * @returns {string | undefined} normalized href, or undefined when unacceptable.
 */
export function normalizeUrl(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.length > MAX_URL_LENGTH) return undefined;
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  if (url.username !== '' || url.password !== '') return undefined;
  return url.href;
}

/**
 * Normalize a page title for storage.
 * @param {unknown} raw - candidate title.
 * @returns {string} cleaned title (possibly empty).
 */
export function normalizeTitle(raw) {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, MAX_TITLE_LENGTH);
}

/**
 * Normalize a favicon address for storage: only http(s) URLs are kept, so the
 * history file never carries scriptable schemes.
 * @param {unknown} raw - candidate favicon URL.
 * @returns {string | undefined} cleaned favicon URL, or undefined when unacceptable.
 */
export function normalizeFavicon(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.length > MAX_FAVICON_LENGTH) return undefined;
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  if (url.username !== '' || url.password !== '') return undefined;
  return url.href;
}

/**
 * Normalize a page preview for storage: only a bounded `data:image/*;base64`
 * URL is kept, so the history file never carries scriptable payloads.
 * @param {unknown} raw - candidate preview data URL.
 * @returns {string | undefined} cleaned preview, or undefined when unacceptable.
 */
export function normalizePreview(raw) {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim();
  if (value === '' || value.length > MAX_PREVIEW_LENGTH) return undefined;
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return undefined;
  return value;
}

/**
 * Normalize a session identifier for storage.
 * @param {unknown} raw - candidate session id.
 * @returns {string | undefined} cleaned id.
 */
export function normalizeSessionId(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.length > 200) return undefined;
  return trimmed;
}

/**
 * @param {unknown} value - candidate timestamp.
 * @param {number} fallback - value used when invalid.
 * @returns {number} epoch milliseconds.
 */
function timestamp(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

/**
 * Create the JSON-backed history store.
 * @param {string} file - absolute path of the history file.
 * @returns {{list: Function, visit: Function, remove: Function, clear: Function, file: string}} store
 */
export function createHistoryStore(file) {
  /** @type {{id: string, url: string, title: string, firstVisitedAt: number, lastVisitedAt: number, visitCount: number, sessionId?: string}[]} */
  let entries = [];
  let loading;
  let loaded = false;
  let writeChain = Promise.resolve();

  async function load() {
    if (loaded) return;
    if (loading === undefined) {
      loading = (async () => {
        try {
          const raw = await fs.readFile(file, 'utf8');
          const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed?.entries) ? parsed.entries : [];
          entries = list
            .map((item) => ({
              id: typeof item?.id === 'string' && item.id !== '' ? item.id : randomUUID(),
              url: normalizeUrl(item?.url),
              title: normalizeTitle(item?.title),
              favicon: normalizeFavicon(item?.favicon),
              preview: normalizePreview(item?.preview),
              previewAt: timestamp(item?.previewAt, 0),
              firstVisitedAt: timestamp(item?.firstVisitedAt, Date.now()),
              lastVisitedAt: timestamp(item?.lastVisitedAt, timestamp(item?.firstVisitedAt, Date.now())),
              visitCount: typeof item?.visitCount === 'number' && item.visitCount > 0 ? Math.floor(item.visitCount) : 1,
              sessionId: normalizeSessionId(item?.sessionId),
            }))
            .filter((item) => item.url !== undefined)
            .sort((a, b) => b.lastVisitedAt - a.lastVisitedAt)
            .slice(0, MAX_ENTRIES);
        } catch (error) {
          if (error?.code !== 'ENOENT') {
            // A corrupt file must not take the plugin down; start clean.
            console.error('[dsh-sidebar-browser-suite] history read failed:', error);
          }
          entries = [];
        } finally {
          loaded = true;
        }
      })();
    }
    await loading;
  }

  /** Drop previews beyond the retention window so the file stays small. */
  function prunePreviews() {
    for (let index = PREVIEW_KEEP; index < entries.length; index += 1) {
      if (entries[index].preview !== undefined) {
        entries[index].preview = undefined;
        entries[index].previewAt = 0;
      }
    }
  }

  function persist() {
    prunePreviews();
    writeChain = writeChain
      .then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true });
        const tmp = `${file}.tmp`;
        const payload = JSON.stringify({ version: 1, updatedAt: Date.now(), entries }, null, 2);
        await fs.writeFile(tmp, payload, 'utf8');
        await fs.rename(tmp, file);
      })
      .catch((error) => {
        console.error('[dsh-sidebar-browser-suite] history write failed:', error);
      });
    return writeChain;
  }

  return {
    file,
    async list({ query = '', limit = 200 } = {}) {
      await load();
      const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
      const max = Number.isFinite(limit) ? Math.min(Math.max(Math.floor(limit), 1), MAX_ENTRIES) : 200;
      const filtered = q === ''
        ? entries
        : entries.filter((entry) => entry.url.toLowerCase().includes(q) || entry.title.toLowerCase().includes(q));
      return { entries: filtered.slice(0, max), total: filtered.length };
    },
    async visit({ url, title, sessionId, at } = {}) {
      await load();
      const href = normalizeUrl(url);
      if (href === undefined) return { ok: false, error: 'invalid-url' };
      const now = timestamp(at, Date.now());
      const cleanTitle = normalizeTitle(title);
      const sid = normalizeSessionId(sessionId);
      const existingIndex = entries.findIndex((entry) => entry.url === href);
      let entry;
      if (existingIndex >= 0) {
        const [existing] = entries.splice(existingIndex, 1);
        entry = {
          ...existing,
          title: cleanTitle !== '' ? cleanTitle : existing.title,
          lastVisitedAt: Math.max(now, existing.lastVisitedAt),
          visitCount: existing.visitCount + 1,
          sessionId: sid ?? existing.sessionId,
        };
      } else {
        entry = {
          id: randomUUID(),
          url: href,
          title: cleanTitle !== '' ? cleanTitle : new URL(href).hostname,
          firstVisitedAt: now,
          lastVisitedAt: now,
          visitCount: 1,
          sessionId: sid,
        };
      }
      entries.unshift(entry);
      if (entries.length > MAX_ENTRIES) entries = entries.slice(0, MAX_ENTRIES);
      await persist();
      return { ok: true, entry };
    },
    async remove({ id } = {}) {
      await load();
      if (typeof id !== 'string' || id === '') return { ok: false, error: 'invalid-id' };
      const before = entries.length;
      entries = entries.filter((entry) => entry.id !== id);
      const removed = entries.length !== before;
      if (removed) await persist();
      return { ok: true, removed };
    },
    /**
     * Attach a favicon to the entry for an address. Update-only: the visit that
     * created the entry always precedes the page's favicon event, so a miss
     * simply means nothing to update.
     */
    async favicon({ url, favicon } = {}) {
      await load();
      const href = normalizeUrl(url);
      const icon = normalizeFavicon(favicon);
      if (href === undefined || icon === undefined) return { ok: false, error: 'invalid-input' };
      const entry = entries.find((item) => item.url === href);
      if (entry === undefined || entry.favicon === icon) return { ok: true, updated: false };
      entry.favicon = icon;
      await persist();
      return { ok: true, updated: true };
    },
    /**
     * Attach a rendered page preview (a JPEG data URL) to the entry for an
     * address. Update-only, like `favicon`: a miss simply means the address was
     * never visited, so there is nothing to decorate.
     */
    async preview({ url, preview, at } = {}) {
      await load();
      const href = normalizeUrl(url);
      const image = normalizePreview(preview);
      if (href === undefined || image === undefined) return { ok: false, error: 'invalid-input' };
      const entry = entries.find((item) => item.url === href);
      if (entry === undefined) return { ok: true, updated: false };
      if (entry.preview === image) return { ok: true, updated: false };
      entry.preview = image;
      entry.previewAt = timestamp(at, Date.now());
      await persist();
      return { ok: true, updated: true };
    },
    /**
     * Look up one entry by address, for the capture scheduler.
     * @returns {Promise<object | undefined>} the stored entry, when present.
     */
    async find(url) {
      await load();
      const href = normalizeUrl(url);
      if (href === undefined) return undefined;
      return entries.find((item) => item.url === href);
    },
    async clear() {
      await load();
      entries = [];
      await persist();
      return { ok: true };
    },
  };
}

/**
 * @param {import('node:http').ServerResponse} res - response to write.
 * @param {number} status - HTTP status.
 * @param {unknown} payload - JSON body.
 */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Read a JSON body with a size cap.
 * @param {import('node:http').IncomingMessage} req - request stream.
 * @param {number} [maxBytes] - body cap for this request.
 * @returns {Promise<{ok: true, value: any} | {ok: false, error: string}>} parsed body.
 */
async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let total = 0;
  let tooLarge = false;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > maxBytes) {
      tooLarge = true;
      continue;
    }
    chunks.push(buffer);
  }
  if (tooLarge) return { ok: false, error: 'body-too-large' };
  if (total === 0) return { ok: true, value: {} };
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return { ok: true, value };
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
}

/**
 * Create the HTTP handler for the history API.
 * @param {ReturnType<typeof createHistoryStore>} store - history store.
 * @param {{thumbnailer?: ReturnType<typeof createThumbnailer>}} [options] - optional
 *   page thumbnailer used by the `/history/preview/capture` backfill route.
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>} handler
 */
export function createHandler(store, options = {}) {
  const thumbnailer = options.thumbnailer;
  /** Addresses being captured right now, so a redraw cannot double-enqueue. */
  const inflight = new Map();
  /** Addresses that failed recently; retried after this cool-down expires. */
  const failedAt = new Map();
  const FAILED_RETRY_MS = 60 * 60 * 1000;

  /**
   * Queue background captures for addresses whose preview is missing or stale.
   * @param {unknown[]} candidates - raw addresses from the request body.
   * @returns {number} how many captures were newly queued.
   */
  function queueCaptures(candidates) {
    if (thumbnailer === undefined || !thumbnailer.available()) return 0;
    let queued = 0;
    for (const candidate of candidates.slice(0, 12)) {
      const href = normalizeUrl(candidate);
      if (href === undefined || inflight.has(href)) continue;
      const failed = failedAt.get(href);
      if (failed !== undefined && Date.now() - failed < FAILED_RETRY_MS) continue;
      void store.find(href).then((entry) => {
        if (entry !== undefined && entry.preview !== undefined
          && Date.now() - (entry.previewAt ?? 0) < PREVIEW_MAX_AGE_MS) return;
        const work = thumbnailer.capture(href)
          .then((result) => {
            if (result.ok) return store.preview({ url: href, preview: result.dataUrl });
            failedAt.set(href, Date.now());
            return undefined;
          })
          .catch(() => failedAt.set(href, Date.now()))
          .finally(() => inflight.delete(href));
        inflight.set(href, work);
        queued += 1;
      }).catch(() => {});
    }
    return queued;
  }

  return async function handler(req, res) {
    try {
      const method = (req.method ?? 'GET').toUpperCase();
      const url = new URL(req.url ?? '/', 'http://localhost');
      let sub = url.pathname;
      if (sub.startsWith(PREFIX)) sub = sub.slice(PREFIX.length);
      if (sub === '' || sub === '/') sub = '/history';
      const action = ROUTES.get(`${method} ${sub}`);
      if (action === undefined) {
        const known = [...ROUTES.keys()].some((key) => key.endsWith(` ${sub}`));
        sendJson(res, known ? 405 : 404, { ok: false, error: known ? 'method-not-allowed' : 'not-found' });
        return;
      }
      if (action === 'list') {
        const limitRaw = url.searchParams.get('limit');
        const limit = limitRaw === null ? 200 : Number(limitRaw);
        const result = await store.list({ query: url.searchParams.get('q') ?? '', limit });
        sendJson(res, 200, { ok: true, ...result });
        return;
      }
      const body = await readJsonBody(req, action === 'preview' ? MAX_PREVIEW_BODY_BYTES : MAX_BODY_BYTES);
      if (!body.ok) {
        sendJson(res, body.error === 'body-too-large' ? 413 : 400, { ok: false, error: body.error });
        return;
      }
      const input = body.value && typeof body.value === 'object' ? body.value : {};
      if (action === 'visit') {
        const result = await store.visit(input);
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }
      if (action === 'favicon') {
        const result = await store.favicon(input);
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }
      if (action === 'preview') {
        const result = await store.preview(input);
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }
      if (action === 'previewCapture') {
        const candidates = Array.isArray(input.urls) ? input.urls : [];
        const queued = queueCaptures(candidates);
        const available = thumbnailer !== undefined && thumbnailer.available();
        sendJson(res, 200, { ok: true, available, queued });
        return;
      }
      if (action === 'remove') {
        const result = await store.remove(input);
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }
      const result = await store.clear();
      sendJson(res, 200, result);
    } catch (error) {
      console.error('[dsh-sidebar-browser-suite] history request failed:', error);
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'internal' });
      else res.end();
    }
  };
}

/**
 * Resolve the durable storage location under the DSH home directory.
 * @param {NodeJS.ProcessEnv} env - process environment.
 * @returns {string} absolute history file path.
 */
export function historyFilePath(env = process.env) {
  const home = typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim() !== ''
    ? env.DSH_HOME
    : path.join(os.homedir(), '.dsh');
  // The directory keeps the original name so existing users keep their history
  // across the package rename.
  return path.join(home, 'sidebar-suite', 'browser-history.json');
}

/** Required Host services. */
export const inject = ['webServer'];

/**
 * Host plugin body: register the history API on the DSH web server.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 */
export function apply(ctx) {
  const store = createHistoryStore(historyFilePath());
  const webServer = ctx.webServer ?? (typeof ctx.get === 'function' ? ctx.get('webServer') : undefined);
  if (webServer === undefined) return;
  const thumbnailer = createThumbnailer();
  const handler = createHandler(store, { thumbnailer });
  ctx.effect(
    // `anonymous`: the page reaches this route with a plain same-origin `fetch`, which carries no
    // connection credentials — the same reason dsh-client-modules serves bundle scripts anonymously.
    // Exposure stays bounded by the webserver's browser-trust fence (Host/Origin/Fetch-Metadata),
    // which rejects DNS-rebinding and cross-site reads and never applies to loopback clients.
    () => webServer.register({ kind: 'prefix', path: PREFIX, auth: 'anonymous', handler }),
    'dsh-sidebar-browser-suite: history api',
  );
  ctx.effect(
    () => thumbnailer.close(),
    'dsh-sidebar-browser-suite: thumbnail browser cleanup',
  );
}
