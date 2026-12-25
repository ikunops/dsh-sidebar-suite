/** Guards that the full-size history page's class names resolve to real CSS rules. */
import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CSS } from '../src/client/styles.js';

test('every class used by the history page has a style rule', () => {
  const path = fileURLToPath(new URL('../src/client/history/HistoryPage.js', import.meta.url));
  const source = readFileSync(path, 'utf8');
  const classes = [...new Set(source.match(/dshss-[a-z0-9-]+/g) ?? [])];
  expect(classes.length).toBeGreaterThan(5);
  for (const cls of classes) {
    expect(new RegExp(`\\.${cls}(?=[\\s,{:.\\[])`).test(CSS)).toBe(true);
  }
});
