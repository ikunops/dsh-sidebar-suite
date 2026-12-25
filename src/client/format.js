/** Formatting helpers for history rows. */
import { relativeBucket } from '../shared/time.js';

/**
 * @param {number} timestamp - epoch milliseconds.
 * @param {(key: string, params?: Record<string, string>) => string} t - locale lookup.
 * @returns {string} localized relative time.
 */
export function formatRelative(timestamp, t) {
  const bucket = relativeBucket(timestamp);
  if (bucket.key === 'now') return t('time.now');
  if (bucket.key === 'minutes') return t('time.minutes', { count: String(bucket.count) });
  if (bucket.key === 'hours') return t('time.hours', { count: String(bucket.count) });
  if (bucket.key === 'days') return t('time.days', { count: String(bucket.count) });
  return bucket.date ?? '';
}
