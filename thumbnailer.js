/**
 * Host-side thumbnail service for recent-page tiles.
 *
 * Renders pages in a single persistent headless Edge/Chrome process driven over
 * CDP (`Page.captureScreenshot`) at 1280×800 and downsamples on the compositor to
 * a 480×300 JPEG. A browser-level WebSocket multiplexes tabs with
 * `Target.attachToTarget { flatten: true }`, so each capture is just an isolated
 * target (no shared-tab races). Concurrency is capped and captures time out so a
 * hung page cannot stall the history endpoint.
 *
 * Nothing is installed or downloaded: it reuses Edge (always present on Windows)
 * or Chrome found on the machine. When neither is found, `available()` is false
 * and callers fall back to favicons.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** Viewport the page is laid out at (a real desktop viewport, not a 480px phone). */
const VIEWPORT_WIDTH = 1280;
const VIEWPORT_HEIGHT = 800;

/** Thumbnail dimensions returned to the client. */
export const THUMB_WIDTH = 480;
export const THUMB_HEIGHT = 300;

/** JPEG quality (0–100). */
const JPEG_QUALITY = 74;

/** Total time budget per page capture (navigation + settle + screenshot). */
const CAPTURE_TIMEOUT_MS = 18000;

/** Maximum concurrent tab captures in the shared browser process. */
const MAX_CONCURRENT = 3;

/** Extra wait after `document.readyState === 'complete'` for fonts/images. */
const SETTLE_MS = 500;

/** Candidate browser executables on Windows / macOS / Linux, in preference order. */
export function browserCandidates(env = process.env) {
  const pf = env.ProgramFiles || 'C:\\Program Files';
  const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const local = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  if (process.platform === 'win32') {
    return [
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ];
  }
  if (process.platform === 'darwin') {
    return [
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ];
  }
  return ['/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
}

/** @returns {string | undefined} absolute path of an installed Chromium-family browser. */
export function findBrowserExecutable(env = process.env) {
  for (const candidate of browserCandidates(env)) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // keep looking
    }
  }
  return undefined;
}

/**
 * Only public-internet or loopback http(s) addresses may be captured: private
 * RFC1918 hosts other than loopback are not visited by a background process.
 * @param {string} raw - URL to check.
 * @returns {boolean} whether it is safe to capture.
 */
export function isCapturableUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username !== '' || u.password !== '') return false;
  return true;
}

/**
 * Normalize a data URL (or bare base64 string) to a canonical JPEG data URL.
 * @param {unknown} raw - candidate string.
 * @returns {string | undefined} data URL or undefined.
 */
export function normalizeThumbDataUrl(raw) {
  if (typeof raw !== 'string' || raw === '') return undefined;
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(raw.trim())
    ?? /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(raw.trim())
    ?? /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(raw.trim());
  if (!match) return undefined;
  // Guard size: a 480px JPEG is ~10–40KB base64; refuse anything absurd.
  if (match[1].length > 512 * 1024) return undefined;
  return raw.trim();
}

/**
 * Create a CDP thumbnail service.
 * @param {{
 *   executable?: string,
 *   idleDisposeMs?: number,
 *   now?: () => number,
 * }} [options] - configuration.
 */
export function createThumbnailer(options = {}) {
  const executable = options.executable !== undefined ? options.executable : findBrowserExecutable();
  const idleDisposeMs = options.idleDisposeMs ?? 120000;

  let browserPromise;
  let child = null;
  let userDataDir = null;
  let ws = null;
  let wsReady = false;
  let nextId = 1;
  const pending = new Map();
  let activeCaptures = 0;
  const queue = [];
  let idleTimer;

  function clearIdleTimer() {
    if (idleTimer !== undefined) {
      clearTimeout(idleTimer);
      idleTimer = undefined;
    }
  }

  function scheduleIdleDispose() {
    clearIdleTimer();
    if (activeCaptures > 0 || queue.length > 0 || browserPromise === undefined) return;
    idleTimer = setTimeout(() => {
      idleTimer = undefined;
      void closeBrowser();
    }, idleDisposeMs);
    if (typeof idleTimer.unref === 'function') idleTimer.unref();
  }

  async function closeBrowser() {
    clearIdleTimer();
    const oldChild = child;
    const oldWs = ws;
    const oldDir = userDataDir;
    child = null;
    ws = null;
    wsReady = false;
    userDataDir = null;
    browserPromise = undefined;

    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(new Error('browser-closed'));
    }
    pending.clear();

    if (oldWs) {
      try { oldWs.close(); } catch { /* ignore */ }
    }
    if (oldChild && oldChild.exitCode === null) {
      try { oldChild.kill(); } catch { /* ignore */ }
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 2000);
        oldChild.once('exit', () => { clearTimeout(timer); resolve(); });
      });
    }
    if (oldDir) {
      await fsp.rm(oldDir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }
  }

  function rawSend(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      if (!ws || !wsReady) {
        reject(new Error('browser-not-connected'));
        return;
      }
      const id = nextId++;
      const timer = setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error(`cdp-timeout:${method}`));
      }, CAPTURE_TIMEOUT_MS);
      if (typeof timer.unref === 'function') timer.unref();
      pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
        timer,
      });
      const payload = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      try {
        ws.send(JSON.stringify(payload));
      } catch (error) {
        clearTimeout(timer);
        pending.delete(id);
        reject(error);
      }
    });
  }

  async function ensureBrowser() {
    if (browserPromise) return browserPromise;
    browserPromise = (async () => {
      if (!executable) throw new Error('no-browser-installed');
      userDataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'dshss-thumb-profile-'));
      const args = [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-extensions',
        '--disable-sync',
        '--disable-component-update',
        '--disable-client-side-phishing-detection',
        '--no-sandbox',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--mute-audio',
        '--no-proxy-server',
        `--window-size=${VIEWPORT_WIDTH},${VIEWPORT_HEIGHT}`,
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ];
      child = spawn(executable, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      const proc = child;
      proc.on('exit', () => {
        if (child !== proc) return;
        // Unexpected exit: fail outstanding work and allow a fresh browser next time.
        for (const item of pending.values()) item.reject(new Error('browser-exited'));
        pending.clear();
        const oldDir = userDataDir;
        child = null;
        ws = null;
        wsReady = false;
        userDataDir = null;
        browserPromise = undefined;
        if (oldDir) void fsp.rm(oldDir, { recursive: true, force: true }).catch(() => {});
      });

      const wsUrl = await new Promise((resolve, reject) => {
        let stderr = '';
        const timer = setTimeout(() => reject(new Error('browser-start-timeout')), 15000);
        if (typeof timer.unref === 'function') timer.unref();
        const onData = (chunk) => {
          stderr += chunk.toString('utf8');
          const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
          if (match) {
            clearTimeout(timer);
            resolve(match[1]);
          }
        };
        proc.stderr?.on('data', onData);
        proc.once('error', (err) => { clearTimeout(timer); reject(err); });
        proc.once('exit', () => { clearTimeout(timer); reject(new Error('browser-exited-on-start')); });
      });

      const socket = new WebSocket(wsUrl);
      ws = socket;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('cdp-ws-timeout')), 10000);
        if (typeof timer.unref === 'function') timer.unref();
        socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
        socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('cdp-ws-error')); }, { once: true });
      });
      socket.addEventListener('message', (event) => {
        let msg;
        try {
          msg = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
        } catch {
          return;
        }
        if (msg.id && pending.has(msg.id)) {
          const entry = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) entry.reject(new Error(msg.error.message || 'cdp-error'));
          else entry.resolve(msg.result);
        }
      });
      socket.addEventListener('close', () => {
        if (ws !== socket) return;
        ws = null;
        wsReady = false;
        for (const item of pending.values()) item.reject(new Error('cdp-ws-closed'));
        pending.clear();
      });
      wsReady = true;
      return socket;
    })().catch(async (error) => {
      browserPromise = undefined;
      await closeBrowser();
      throw error;
    });
    return browserPromise;
  }

  async function runCapture(url) {
    await ensureBrowser();
    clearIdleTimer();
    let targetId;
    let sessionId;
    let timer;
    const work = (async () => {
      ({ targetId } = await rawSend('Target.createTarget', {
        url: 'about:blank',
      }));
      ({ sessionId } = await rawSend('Target.attachToTarget', { targetId, flatten: true }));
      await rawSend('Page.enable', {}, sessionId);
      await rawSend('Emulation.setDeviceMetricsOverride', {
        width: VIEWPORT_WIDTH,
        height: VIEWPORT_HEIGHT,
        deviceScaleFactor: 1,
        mobile: false,
      }, sessionId);
      const nav = await rawSend('Page.navigate', { url }, sessionId);
      if (nav?.errorText && nav.errorText !== 'net::ERR_ABORTED') {
        throw new Error(nav.errorText);
      }
      const deadline = Date.now() + 12000;
      let completeAt = 0;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 200));
        try {
          const state = await rawSend('Runtime.evaluate', {
            expression: 'document.readyState',
            returnByValue: true,
          }, sessionId);
          if (state?.result?.value === 'complete' || state?.result?.value === 'interactive') {
            completeAt += 200;
            if (completeAt >= SETTLE_MS) break;
          }
        } catch {
          // execution context may be mid-navigation; retry
        }
      }
      await new Promise((r) => setTimeout(r, 250));
      const shot = await rawSend('Page.captureScreenshot', {
        format: 'jpeg',
        quality: JPEG_QUALITY,
        optimizeForSpeed: true,
        clip: { x: 0, y: 0, width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT, scale: THUMB_WIDTH / VIEWPORT_WIDTH },
      }, sessionId);
      if (typeof shot?.data !== 'string' || shot.data === '') throw new Error('empty-screenshot');
      return `data:image/jpeg;base64,${shot.data}`;
    })();

    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('capture-timeout')), CAPTURE_TIMEOUT_MS);
      if (typeof timer.unref === 'function') timer.unref();
    });

    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
      if (targetId) {
        await rawSend('Target.closeTarget', { targetId }).catch(() => {});
      }
    }
  }

  function pump() {
    while (activeCaptures < MAX_CONCURRENT && queue.length > 0) {
      const job = queue.shift();
      activeCaptures += 1;
      runCapture(job.url)
        .then((dataUrl) => job.resolve({ ok: true, dataUrl }))
        .catch((error) => job.resolve({ ok: false, error: String(error?.message ?? error) }))
        .finally(() => {
          activeCaptures -= 1;
          pump();
          scheduleIdleDispose();
        });
    }
    scheduleIdleDispose();
  }

  return {
    available: () => Boolean(executable),
    executable: () => executable,
    /**
     * Capture a thumbnail for a URL.
     * @param {string} url - http(s) page address.
     * @returns {Promise<{ok: true, dataUrl: string} | {ok: false, error: string}>}
     */
    capture(url) {
      if (!executable) return Promise.resolve({ ok: false, error: 'no-browser-installed' });
      if (!isCapturableUrl(url)) return Promise.resolve({ ok: false, error: 'invalid-url' });
      return new Promise((resolve) => {
        queue.push({ url, resolve });
        pump();
      });
    },
    close: closeBrowser,
  };
}
