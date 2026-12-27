/**
 * Per-tab browser session: owns the Electron <webview> (or Web iframe) guest,
 * the tab's back/forward stack, persistence and history recording.
 *
 * Written against the public desktop bridge (`window.dshDesktop.browser`) and
 * the documented webview events, mirroring the built-in sidebar browser.
 */
import { parseBrowserAddress, titleFromUrl } from '../../shared/url.js';
import { BROWSER_STORAGE_PREFIX } from '../constants.js';
import { recordVisit, recordFavicon } from './historyClient.js';
import { schedulePreviewCapture } from './pageThumb.js';

/** Maximum entries kept per tab stack. */
const MAX_STACK = 100;

/**
 * @param {string} sessionId - owning session.
 * @returns {string} localStorage key.
 */
function storageKey(sessionId) {
  return `${BROWSER_STORAGE_PREFIX}.${sessionId}`;
}

/**
 * @param {string} sessionId - owning session.
 * @returns {Record<string, {entries: {url: string, title: string}[], index: number}>} stored tabs.
 */
function loadAllTabs(sessionId) {
  try {
    const raw = localStorage.getItem(storageKey(sessionId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const byTab = parsed && typeof parsed === 'object' ? parsed.byTab : undefined;
    return byTab && typeof byTab === 'object' ? byTab : {};
  } catch {
    return {};
  }
}

/**
 * @param {string} sessionId - owning session.
 * @param {string} tabId - tab id.
 * @param {{entries: {url: string, title: string}[], index: number}} value - stack to keep.
 */
function saveTab(sessionId, tabId, value) {
  try {
    const all = loadAllTabs(sessionId);
    all[tabId] = { entries: value.entries.slice(-MAX_STACK), index: value.index };
    localStorage.setItem(storageKey(sessionId), JSON.stringify({ version: 1, byTab: all }));
  } catch {
    // Storage may be unavailable or full; the in-memory stack still works.
  }
}

/**
 * @param {unknown} value - saved stack.
 * @returns {{entries: {url: string, title: string}[], index: number} | undefined} restored stack.
 */
function restoreTab(value) {
  if (!value || typeof value !== 'object') return undefined;
  const rawEntries = Array.isArray(value.entries) ? value.entries : [];
  const entries = rawEntries
    .filter((entry) => entry && typeof entry.url === 'string' && entry.url !== '')
    .map((entry) => ({
      url: entry.url,
      title: typeof entry.title === 'string' && entry.title !== '' ? entry.title : titleFromUrl(entry.url),
    }));
  if (entries.length === 0) return undefined;
  const rawIndex = Number.isInteger(value.index) ? value.index : entries.length - 1;
  const index = Math.min(Math.max(0, rawIndex), entries.length - 1);
  return { entries, index };
}

/**
 * @typedef {Object} BrowserState
 * @property {{url: string, title: string}[]} entries - per-tab stack.
 * @property {number} index - current stack position (-1 when empty).
 * @property {boolean} loading - a main-frame load is in flight.
 * @property {{code?: number, description?: string} | undefined} error - load failure.
 * @property {string | undefined} addressFailure - refusal reason for typed input.
 * @property {number} addressRevision - bumps whenever the address bar should resync.
 * @property {string} title - current page title.
 * @property {boolean} addressUnknown - in-page navigation on an opaque iframe.
 */

/**
 * Create a browser session for one sidebar tab.
 * @param {{
 *   tabId: string,
 *   sessionId: string,
 *   initialUrl?: string,
 *   getWorkspaces?: () => any,
 *   openInNewTab?: (url: string) => void,
 *   onTitle?: (title: string) => void,
 * }} options - session wiring.
 * @returns {{
 *   getState: () => BrowserState,
 *   subscribe: (listener: (state: BrowserState) => void) => () => void,
 *   attach: (container: HTMLElement, initialUrl?: string) => void,
 *   detach: () => void,
 *   dispose: () => void,
 *   loadInput: (raw: string) => void,
 *   navigateTo: (url: string, options?: {push?: boolean, index?: number}) => void,
 *   back: () => void,
 *   forward: () => void,
 *   reload: () => void,
 *   openHistoryUrl: (url: string) => void,
 * }} session - controller handle.
 */
export function createBrowserSession(options) {
  const { tabId, sessionId } = options;
  const carrier = typeof globalThis !== 'undefined' ? globalThis.dshDesktop : undefined;
  const bridge = carrier && carrier.protocolVersion === 1 ? carrier.browser : undefined;
  const applicationOrigin = (() => {
    try {
      return window.location.origin;
    } catch {
      return undefined;
    }
  })();

  /** @type {BrowserState} */
  let state = {
    entries: [],
    index: -1,
    loading: false,
    error: undefined,
    addressFailure: undefined,
    addressRevision: 0,
    title: '',
    addressUnknown: false,
  };
  const restored = restoreTab(loadAllTabs(sessionId)[tabId]);
  if (restored !== undefined) {
    state.entries = restored.entries;
    state.index = restored.index;
    state.title = restored.entries[restored.index].title;
  }

  const listeners = new Set();
  let container = null;
  let guest = null;
  let lease = null;
  let ready = false;
  let creating = false;
  let disposed = false;
  let firstDocument = true;
  let pendingUrl;
  let pendingIndex;
  let unsubOpen;
  let generation = 0;

  /**
   * @param {Partial<BrowserState>} patch - fields to merge.
   */
  function set(patch) {
    const previousTitle = state.title;
    state = { ...state, ...patch };
    if (state.title !== previousTitle) {
      try {
        options.onTitle?.(state.title);
      } catch {
        // Title observers must never break navigation.
      }
    }
    for (const listener of [...listeners]) {
      try {
        listener(state);
      } catch (error) {
        console.error('[dsh-sidebar-browser-suite] browser listener failed:', error);
      }
    }
  }

  function persist() {
    saveTab(sessionId, tabId, { entries: state.entries, index: state.index });
  }

  /**
   * @param {string} url - visited URL.
   * @param {string} title - page title.
   */
  /** How long a repeat of the same address is treated as the same visit rather than a new one. */
  const RECORD_REPEAT_MS = 5000;
  let lastRecorded = { url: '', at: 0 };
  let lastFavicon = { url: '', favicon: '' };

  function record(url, title) {
    const now = Date.now();
    // A page that reloads itself (live-reload previews do) commits the same address again and again;
    // counting each commit would drown the real history in one entry.
    if (url === lastRecorded.url && now - lastRecorded.at < RECORD_REPEAT_MS) return;
    lastRecorded = { url, at: now };
    try {
      void recordVisit({ url, title, sessionId }).catch(() => {});
    } catch {
      // Recording is best-effort; navigation never depends on it.
    }
  }

  /**
   * Attach the page's favicon to its history entry, once per page and icon.
   * @param {string} url - committed page address.
   * @param {string} favicon - favicon URL the webview reported.
   */
  function recordIcon(url, favicon) {
    if (url === lastFavicon.url && favicon === lastFavicon.favicon) return;
    lastFavicon = { url, favicon };
    try {
      void recordFavicon({ url, favicon }).catch(() => {});
    } catch {
      // Recording is best-effort; navigation never depends on it.
    }
  }

  /**
   * Resolve the workspace key used by the guest partition map.
   * @returns {Promise<string>} workspace key.
   */
  async function resolveWorkspace() {
    let source;
    try {
      source = options.getWorkspaces?.();
    } catch {
      source = undefined;
    }
    if (!source || typeof source.getSnapshot !== 'function') return `session:${sessionId}`;
    const keyOf = (snap) => {
      const items = snap && Array.isArray(snap.items) ? snap.items : [];
      const item = items.find((entry) => entry && Array.isArray(entry.sessionIds) && entry.sessionIds.includes(sessionId));
      return item && typeof item.path === 'string' && item.path !== '' ? `cwd:${item.path}` : `session:${sessionId}`;
    };
    try {
      const snapshot = source.getSnapshot();
      if (snapshot && snapshot.phase === 'ready') return keyOf(snapshot);
      return await new Promise((resolve) => {
        let settled = false;
        let unsubscribe;
        let timer;
        const finish = (value) => {
          if (settled) return;
          settled = true;
          try {
            unsubscribe?.();
          } catch {
            // ignore
          }
          clearTimeout(timer);
          resolve(value);
        };
        unsubscribe = typeof source.subscribe === 'function'
          ? source.subscribe(() => {
            const next = source.getSnapshot();
            if (next && next.phase === 'ready') finish(keyOf(next));
          })
          : undefined;
        timer = setTimeout(() => finish(keyOf(source.getSnapshot())), 2500);
      });
    } catch {
      return `session:${sessionId}`;
    }
  }

  /**
   * @param {string} url - URL to load in the current guest.
   */
  function loadIntoGuest(url) {
    const el = guest;
    if (!el) return;
    if (bridge) {
      pendingUrl = undefined;
      try {
        const result = el.loadURL(url);
        if (result && typeof result.catch === 'function') {
          result.catch((error) => {
            const code = error && typeof error === 'object' ? error.code : undefined;
            const message = String(error?.message ?? error ?? '');
            if (code === 'ERR_ABORTED' || message.includes('ERR_ABORTED')) return;
            if (guest === el) set({ loading: false, error: { code: undefined, description: message } });
          });
        }
      } catch (error) {
        set({ loading: false, error: { code: undefined, description: String(error?.message ?? error) } });
      }
      return;
    }
    pendingUrl = url;
    try {
      el.src = url;
    } catch (error) {
      set({ loading: false, error: { code: undefined, description: String(error?.message ?? error) } });
    }
  }

  /**
   * Record a committed main-frame navigation.
   * @param {string} url - normalized URL.
   * @param {string} title - page title.
   */
  function commit(url, title) {
    const current = state;
    let entries = current.entries;
    let index = current.index;
    const resolvedTitle = title || titleFromUrl(url);
    if (pendingIndex !== undefined && entries[pendingIndex] && entries[pendingIndex].url === url) {
      index = pendingIndex;
      pendingIndex = undefined;
      entries = entries.slice();
      entries[index] = { url, title: title || entries[index].title || resolvedTitle };
    } else if (entries[index] && entries[index].url === url) {
      entries = entries.slice();
      entries[index] = { url, title: title || entries[index].title || resolvedTitle };
    } else {
      pendingIndex = undefined;
      entries = entries.slice(0, index + 1).concat([{ url, title: resolvedTitle }]);
      if (entries.length > MAX_STACK) entries = entries.slice(entries.length - MAX_STACK);
      index = entries.length - 1;
    }
    persist();
    set({
      entries,
      index,
      title: entries[index].title,
      loading: false,
      error: undefined,
      addressFailure: undefined,
      addressRevision: current.addressRevision + 1,
      addressUnknown: false,
    });
    record(url, entries[index].title);
  }

  /**
   * Read the webview's current state after an event.
   * @param {boolean} committed - whether a main-frame document committed.
   */
  function observe(committed) {
    const el = guest;
    if (!el || !ready || !bridge) return;
    try {
      const raw = typeof el.getURL === 'function' ? el.getURL() : '';
      const parsed = parseBrowserAddress(raw, applicationOrigin);
      if (committed && parsed.ok) {
        if (firstDocument) {
          firstDocument = false;
          try {
            el.clearHistory();
          } catch {
            // clearHistory is an optimization only.
          }
        }
        const title = (typeof el.getTitle === 'function' && el.getTitle()) || parsed.target.title;
        commit(parsed.target.url, title);
      }
      const loading = !state.error && typeof el.isLoading === 'function' && el.isLoading();
      if (loading !== state.loading) set({ loading });
    } catch (error) {
      console.error('[dsh-sidebar-browser-suite] browser observe failed:', error);
    }
  }

  /**
   * @param {string} rawUrl - URL requested by the guest (target=_blank / window.open).
   */
  function handleOpenRequested(rawUrl) {
    const parsed = parseBrowserAddress(rawUrl, applicationOrigin);
    if (!parsed.ok) return;
    if (typeof options.openInNewTab === 'function') {
      try {
        options.openInNewTab(parsed.target.url);
        return;
      } catch {
        // fall through to in-tab navigation
      }
    }
    navigateTo(parsed.target.url, { push: true });
  }

  /**
   * @param {HTMLElement} el - webview element.
   */
  function bindWebview(el) {
    el.addEventListener('dom-ready', () => {
      if (guest !== el) return;
      ready = true;
      observe(false);
      // dom-ready fires after EVERY committed document, not just the first one.
      // The current stack entry must never be re-issued here: each load commits
      // again and fires dom-ready again, an endless reload loop. Only an
      // explicitly pending request may start a load — mirrors the shipped
      // browser's loadPending().
      if (pendingUrl) loadIntoGuest(pendingUrl);
    });
    el.addEventListener('did-navigate', () => {
      if (guest === el) observe(true);
    });
    el.addEventListener('did-navigate-in-page', (event) => {
      if (guest === el && event.isMainFrame !== false) observe(true);
    });
    el.addEventListener('did-start-navigation', (event) => {
      if (guest === el && event.isMainFrame !== false) set({ loading: true, error: undefined });
    });
    el.addEventListener('did-start-loading', () => {
      if (guest === el) observe(false);
    });
    el.addEventListener('did-stop-loading', () => {
      if (guest !== el) return;
      observe(false);
      // The page just finished loading: schedule the recent-tile preview capture
      // for the committed address (best-effort; skipped for iframe guests).
      schedulePreviewCapture(el, state.entries[state.index]?.url);
    });
    el.addEventListener('page-title-updated', () => {
      if (guest === el) observe(true);
    });
    el.addEventListener('page-favicon-updated', (event) => {
      if (guest !== el) return;
      const favicons = Array.isArray(event?.favicons) ? event.favicons : [];
      const icon = favicons.find((candidate) => typeof candidate === 'string' && /^https?:\/\//i.test(candidate));
      const pageUrl = state.entries[state.index]?.url;
      if (icon === undefined || pageUrl === undefined) return;
      recordIcon(pageUrl, icon);
    });
    el.addEventListener('did-fail-load', (event) => {
      if (guest !== el || event.isMainFrame === false || event.errorCode === -3) return;
      pendingIndex = undefined;
      set({ loading: false, error: { code: event.errorCode, description: event.errorDescription } });
    });
    for (const name of ['render-process-gone', 'destroyed']) {
      el.addEventListener(name, () => {
        if (guest === el) guestGone();
      });
    }
  }

  /** A lost or destroyed guest becomes a load failure the Reload button can retry. */
  function guestGone() {
    dropGuest();
    if (!disposed) {
      set({ loading: false, error: { code: undefined, description: 'guest-destroyed' } });
    }
  }

  async function createGuest() {
    if (disposed || guest || creating || container === null) return;
    creating = true;
    const myGeneration = ++generation;
    try {
      if (bridge) {
        const workspaceKey = await resolveWorkspace();
        if (disposed || myGeneration !== generation) return;
        const reservation = await bridge.acquire(workspaceKey);
        if (disposed || myGeneration !== generation) {
          try {
            await bridge.release(reservation.lease);
          } catch {
            // ignore
          }
          return;
        }
        lease = reservation.lease;
        const el = document.createElement('webview');
        el.className = 'dshss-webview';
        el.dataset.sidebarBrowserFrame = 'webview';
        el.setAttribute('name', reservation.lease);
        el.setAttribute('partition', reservation.partition);
        el.setAttribute('allowpopups', '');
        el.setAttribute('src', `about:blank#${reservation.lease}`);
        bindWebview(el);
        try {
          unsubOpen = bridge.onOpenRequested(reservation.lease, (url) => handleOpenRequested(url));
        } catch {
          unsubOpen = undefined;
        }
        guest = el;
        container.appendChild(el);
      } else {
        const el = document.createElement('iframe');
        el.className = 'dshss-iframe';
        el.dataset.sidebarBrowserFrame = 'iframe';
        el.setAttribute('sandbox', 'allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox');
        el.setAttribute('referrerpolicy', 'no-referrer');
        el.setAttribute('title', 'Sidebar browser');
        el.addEventListener('load', onIframeLoad);
        guest = el;
        ready = true;
        container.appendChild(el);
        if (pendingUrl) loadIntoGuest(pendingUrl);
      }
    } catch (error) {
      if (!disposed) {
        set({ loading: false, error: { code: undefined, description: String(error?.message ?? error) } });
      }
    } finally {
      creating = false;
    }
  }

  function onIframeLoad() {
    if (!guest || bridge) return;
    if (pendingUrl) {
      const url = pendingUrl;
      pendingUrl = undefined;
      commit(url, titleFromUrl(url));
      return;
    }
    let href;
    try {
      href = guest.contentWindow?.location?.href;
    } catch {
      href = undefined;
    }
    if (typeof href === 'string') {
      const parsed = parseBrowserAddress(href, applicationOrigin);
      if (parsed.ok) {
        commit(parsed.target.url, parsed.target.title);
        return;
      }
    }
    set({ loading: false, addressUnknown: true });
  }

  /** Remove the guest element and release its lease. */
  function dropGuest() {
    generation++;
    if (unsubOpen) {
      try {
        unsubOpen();
      } catch {
        // ignore
      }
      unsubOpen = undefined;
    }
    const el = guest;
    guest = null;
    if (el) {
      try {
        el.remove();
      } catch {
        // ignore
      }
    }
    const oldLease = lease;
    lease = null;
    if (oldLease && bridge) {
      try {
        const result = bridge.release(oldLease);
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch {
        // ignore
      }
    }
    ready = false;
    firstDocument = true;
    pendingIndex = undefined;
  }

  /**
   * @param {string} url - validated URL.
   * @param {{push?: boolean, index?: number}} [navigateOptions] - stack behavior.
   */
  function navigateTo(url, navigateOptions = {}) {
    const push = navigateOptions.push !== false;
    const current = state;
    let entries = current.entries;
    let index = current.index;
    if (push) {
      entries = entries.slice(0, index + 1).concat([{ url, title: titleFromUrl(url) }]);
      if (entries.length > MAX_STACK) entries = entries.slice(entries.length - MAX_STACK);
      index = entries.length - 1;
      pendingIndex = undefined;
    } else {
      index = navigateOptions.index ?? index;
      pendingIndex = index;
    }
    pendingUrl = url;
    persist();
    set({
      entries,
      index,
      title: entries[index]?.title ?? titleFromUrl(url),
      loading: true,
      error: undefined,
      addressFailure: undefined,
      addressRevision: current.addressRevision + 1,
      addressUnknown: false,
    });
    if (ready && guest) loadIntoGuest(url);
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /**
     * Mount the guest inside a component-owned container.
     * @param {HTMLElement} el - viewport container.
     * @param {string} [initialUrlValue] - optional initial URL from navigation params.
     */
    attach(el, initialUrlValue) {
      if (disposed) return;
      container = el;
      const rawInitial = typeof initialUrlValue === 'string' && initialUrlValue !== '' ? initialUrlValue : options.initialUrl;
      const initial = typeof rawInitial === 'string' && rawInitial !== ''
        ? parseBrowserAddress(rawInitial, applicationOrigin)
        : undefined;
      if (initial && initial.ok) {
        const currentUrl = state.entries[state.index]?.url;
        if (currentUrl !== initial.target.url) {
          const entries = state.entries.slice(0, state.index + 1).concat([{ url: initial.target.url, title: initial.target.title }]);
          const index = entries.length - 1;
          persist();
          set({
            entries,
            index,
            title: initial.target.title,
            addressRevision: state.addressRevision + 1,
          });
        }
      }
      pendingUrl = state.entries[state.index]?.url;
      if (pendingUrl) set({ loading: true });
      void createGuest();
    },
    detach() {
      container = null;
      pendingUrl = undefined;
      dropGuest();
    },
    dispose() {
      disposed = true;
      listeners.clear();
      container = null;
      pendingUrl = undefined;
      dropGuest();
      try {
        options.onTitle?.('');
      } catch {
        // ignore
      }
    },
    loadInput(raw) {
      const parsed = parseBrowserAddress(raw, applicationOrigin);
      if (!parsed.ok) {
        set({ addressFailure: parsed.reason });
        return;
      }
      navigateTo(parsed.target.url, { push: true });
    },
    navigateTo,
    back() {
      if (state.index > 0) navigateTo(state.entries[state.index - 1].url, { push: false, index: state.index - 1 });
    },
    forward() {
      if (state.index < state.entries.length - 1) {
        navigateTo(state.entries[state.index + 1].url, { push: false, index: state.index + 1 });
      }
    },
    reload() {
      const entry = state.entries[state.index];
      if (!entry) return;
      set({ loading: true, error: undefined, addressUnknown: false });
      if (guest && ready) {
        if (bridge) {
          try {
            const result = guest.reload();
            if (result && typeof result.catch === 'function') result.catch(() => {});
            return;
          } catch {
            // fall through to loadURL
          }
        } else {
          try {
            guest.contentWindow.location.reload();
            return;
          } catch {
            // fall through to src assignment
          }
        }
      }
      pendingUrl = entry.url;
      if (guest && ready) loadIntoGuest(entry.url);
      else if (!guest) void createGuest();
    },
    openHistoryUrl(url) {
      navigateTo(url, { push: true });
    },
  };
}
