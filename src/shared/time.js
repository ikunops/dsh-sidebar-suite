/**
 * Time bucketing for history rows.
 */

/**
 * @typedef {{key: 'now' | 'minutes' | 'hours' | 'days' | 'date', count?: number, date?: string}} RelativeBucket
 */

/**
 * Classify a timestamp relative to now.
 * @param {number} timestamp - epoch milliseconds.
 * @param {number} [now] - current time, for tests.
 * @returns {RelativeBucket} bucket describing the timestamp.
 */
export function relativeBucket(timestamp, now = Date.now()) {
  const diff = Math.max(0, now - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return { key: 'now' };
  if (diff < hour) return { key: 'minutes', count: Math.floor(diff / minute) };
  if (diff < day) return { key: 'hours', count: Math.floor(diff / hour) };
  if (diff < 7 * day) return { key: 'days', count: Math.floor(diff / day) };
  return { key: 'date', date: new Date(timestamp).toLocaleString() };
}
