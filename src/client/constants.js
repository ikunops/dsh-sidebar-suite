/** Shared identifiers for the sidebar suite. */

/** Copy namespace used with `ctx.locale`. */
export const NS = 'sidebarSuite';

/** Tab kind of the enhanced browser (shadows the built-in `browser` kind). */
export const BROWSER_KIND = 'browser';

/** Tab kind of the standalone history page. */
export const HISTORY_KIND = 'browser-history';

/** Tab kind of the sidebar's built-in new-tab page (the "start page" in this suite). */
export const GUIDE_KIND = 'guide';

/** Sidebar right tab type id for the browser. */
export const BROWSER_ID = 'dsh-sidebar-browser-suite/browser';

/** Sidebar right tab type id for the history page. */
export const HISTORY_ID = 'dsh-sidebar-browser-suite/history';

/** Document preview renderer id for Markdown with outline. */
export const MARKDOWN_ID = 'dsh-sidebar-browser-suite/markdown';

/** Host history endpoint (relative; works on dsh-app://app and http origins). */
export const HISTORY_API = '/dsh-sidebar-browser-suite/history';

/** Local storage key prefix for per-tab browser state. */
export const BROWSER_STORAGE_PREFIX = 'dsh-sidebar-suite.browser.v1';
