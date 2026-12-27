/**
 * Shared recent-pages loader for the start page and the guide's new-tab page:
 * fetches history on mount, then asks the host to render previews for tiles
 * that lack one and refreshes once the captures have had time to land.
 *
 * Previews are produced by the live webview while browsing (see pageThumb.js)
 * and, for everything else, by the host's headless thumbnailer. Both paths are
 * best-effort: tiles keep their favicon until a preview shows up.
 */
import * as React from 'react';
import { fetchHistory, requestPreviews } from './historyClient.js';

/** Addresses requested for capture in this app run, so remounts stay quiet. */
const requested = new Set();

/** How many tiles may be scheduled for capture per load. */
const BACKFILL_LIMIT = 8;

/** Delay before refetching history after captures were queued. */
const REFETCH_DELAY_MS = 9000;

/**
 * True when an address is a capturable http(s) page.
 * @param {string} url - candidate address.
 * @returns {boolean} verdict.
 */
function isHttpPage(url) {
  return /^https?:\/\//i.test(url);
}

/**
 * Load recent history entries, scheduling preview backfill for the newest
 * tiles that lack a preview.
 * @returns {{entries: any[], status: 'loading'|'ready'|'error'}} recent pages.
 */
export function useRecentPages() {
  const [entries, setEntries] = React.useState([]);
  const [status, setStatus] = React.useState('loading');

  React.useEffect(() => {
    let alive = true;
    let refetchTimer;

    /** Re-read history; refetches never change the ready/error state. */
    const refresh = () => {
      fetchHistory()
        .then((data) => {
          if (alive) setEntries(Array.isArray(data.entries) ? data.entries : []);
        })
        .catch(() => {
          // The initial load already reported the failure mode.
        });
    };

    fetchHistory()
      .then((data) => {
        if (!alive) return;
        const loaded = Array.isArray(data.entries) ? data.entries : [];
        setEntries(loaded);
        setStatus('ready');
        const missing = loaded
          .filter((entry) => entry && isHttpPage(entry.url) && typeof entry.preview !== 'string'
            && !requested.has(entry.url))
          .slice(0, BACKFILL_LIMIT);
        if (missing.length === 0) return;
        for (const entry of missing) requested.add(entry.url);
        requestPreviews(missing.map((entry) => entry.url))
          .then((result) => {
            if (!alive || !result || result.ok !== true || !(result.queued > 0)) return;
            refetchTimer = setTimeout(() => {
              if (alive) refresh();
            }, REFETCH_DELAY_MS);
          })
          .catch(() => {
            // Host without a thumbnailer: tiles stay on their favicons.
          });
      })
      .catch(() => {
        if (alive) setStatus('error');
      });

    return () => {
      alive = false;
      if (refetchTimer !== undefined) clearTimeout(refetchTimer);
    };
  }, []);

  return { entries, status };
}
