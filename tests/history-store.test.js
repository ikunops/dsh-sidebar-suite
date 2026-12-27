/** History store tests: dedupe by URL, newest first, search, removal and durability across restarts. */
import { test, expect, beforeEach, afterEach } from 'bun:test';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHistoryStore } from '../index.js';

let dir;
let file;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dshss-test-'));
  file = join(dir, 'history.json');
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

test('a visit is stored with a generated id and one count', async () => {
  const store = createHistoryStore(file);
  const result = await store.visit({ url: 'https://example.com/a', title: 'A', sessionId: 's1' });
  expect(result.ok).toBe(true);
  expect(result.entry.url).toBe('https://example.com/a');
  expect(result.entry.visitCount).toBe(1);
  expect(result.entry.id).toBeTruthy();
});

test('the same URL is folded into one entry and moves to the front', async () => {
  const store = createHistoryStore(file);
  await store.visit({ url: 'https://example.com/a', title: 'A' });
  await store.visit({ url: 'https://example.com/b', title: 'B' });
  const again = await store.visit({ url: 'https://example.com/a', title: 'A again' });
  expect(again.entry.visitCount).toBe(2);
  expect(again.entry.title).toBe('A again');
  const { entries } = await store.list();
  expect(entries.map((entry) => entry.url)).toEqual(['https://example.com/a', 'https://example.com/b']);
});

test('invalid addresses are refused', async () => {
  const store = createHistoryStore(file);
  expect(await store.visit({ url: 'javascript:alert(1)' })).toEqual({ ok: false, error: 'invalid-url' });
  expect(await store.visit({})).toEqual({ ok: false, error: 'invalid-url' });
  expect((await store.list()).entries).toHaveLength(0);
});

test('search filters url and title and reports the match count', async () => {
  const store = createHistoryStore(file);
  await store.visit({ url: 'https://example.com/alpha', title: 'Alpha' });
  await store.visit({ url: 'https://beta.test/x', title: 'Beta' });
  const byTitle = await store.list({ query: 'alph' });
  expect(byTitle.entries).toHaveLength(1);
  expect(byTitle.total).toBe(1);
  const byUrl = await store.list({ query: 'beta.test' });
  expect(byUrl.entries[0].title).toBe('Beta');
  expect((await store.list()).total).toBe(2);
});

test('remove and clear report what they removed', async () => {
  const store = createHistoryStore(file);
  const { entry } = await store.visit({ url: 'https://example.com/a', title: 'A' });
  expect(await store.remove({ id: entry.id })).toEqual({ ok: true, removed: true });
  expect(await store.remove({ id: entry.id })).toEqual({ ok: true, removed: false });
  expect(await store.remove({})).toEqual({ ok: false, error: 'invalid-id' });
  await store.visit({ url: 'https://example.com/b', title: 'B' });
  expect(await store.clear()).toEqual({ ok: true });
  expect((await store.list()).entries).toHaveLength(0);
});

test('a favicon attaches to the entry for its page and survives a restart', async () => {
  const store = createHistoryStore(file);
  await store.visit({ url: 'https://example.com/a', title: 'A' });
  expect(await store.favicon({ url: 'https://example.com/a', favicon: 'https://example.com/icon.png' }))
    .toEqual({ ok: true, updated: true });
  // Idempotent: the same icon again reports no update and writes nothing.
  expect(await store.favicon({ url: 'https://example.com/a', favicon: 'https://example.com/icon.png' }))
    .toEqual({ ok: true, updated: false });
  // Update-only: an address without an entry (never visited, or cleared) is a no-op,
  // not an invented stub.
  expect(await store.favicon({ url: 'https://example.com/missing', favicon: 'https://x.test/i.png' }))
    .toEqual({ ok: true, updated: false });
  expect(await store.favicon({ url: 'https://example.com/a', favicon: 'data:image/png;base64,AAAA' }))
    .toEqual({ ok: false, error: 'invalid-input' });
  const second = createHistoryStore(file);
  const { entries } = await second.list();
  expect(entries[0].favicon).toBe('https://example.com/icon.png');
});

test('a preview attaches to the entry, refuses junk, and survives a restart', async () => {
  const store = createHistoryStore(file);
  await store.visit({ url: 'https://example.com/a', title: 'A' });
  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKgA/9k=';
  expect(await store.preview({ url: 'https://example.com/a', preview: jpeg }))
    .toEqual({ ok: true, updated: true });
  // Idempotent re-upload of the same image writes nothing.
  expect(await store.preview({ url: 'https://example.com/a', preview: jpeg }))
    .toEqual({ ok: true, updated: false });
  // Update-only: unknown address is a no-op, not an invented stub.
  expect(await store.preview({ url: 'https://example.com/missing', preview: jpeg }))
    .toEqual({ ok: true, updated: false });
  // Only bounded image data URLs pass; scripts and oversize blobs are refused.
  expect(await store.preview({ url: 'https://example.com/a', preview: 'data:text/html;base64,AAAA' }))
    .toEqual({ ok: false, error: 'invalid-input' });
  expect(await store.preview({ url: 'https://example.com/a', preview: `data:image/jpeg;base64,${'A'.repeat(300 * 1024)}` }))
    .toEqual({ ok: false, error: 'invalid-input' });
  const second = createHistoryStore(file);
  const { entries } = await second.list();
  expect(entries[0].preview).toBe(jpeg);
  expect(entries[0].previewAt).toBeGreaterThan(0);
});

test('previews beyond the retention window are pruned from the file', async () => {
  const { PREVIEW_KEEP, MAX_ENTRIES } = await import('../index.js');
  const store = createHistoryStore(file);
  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKgA/9k=';
  for (let index = 0; index < PREVIEW_KEEP + 5 && index < MAX_ENTRIES; index += 1) {
    await store.visit({ url: `https://example.com/${index}`, title: String(index) });
    await store.preview({ url: `https://example.com/${index}`, preview: jpeg });
  }
  const raw = JSON.parse(await readFile(file, 'utf8'));
  expect(raw.entries).toHaveLength(PREVIEW_KEEP + 5);
  expect(raw.entries[0].preview).toBe(jpeg);
  expect(raw.entries[raw.entries.length - 1].preview).toBeUndefined();
  // A fresh store reads the pruned file and still works.
  const second = createHistoryStore(file);
  expect((await second.list()).entries).toHaveLength(PREVIEW_KEEP + 5);
});

test('entries survive a new store over the same file', async () => {
  const first = createHistoryStore(file);
  await first.visit({ url: 'https://example.com/keep', title: 'Keep' });
  const second = createHistoryStore(file);
  const { entries } = await second.list();
  expect(entries.map((entry) => entry.url)).toEqual(['https://example.com/keep']);
  const raw = JSON.parse(await readFile(file, 'utf8'));
  expect(raw.version).toBe(1);
  expect(raw.entries).toHaveLength(1);
});

test('a corrupt file starts empty instead of failing', async () => {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(file, '{not json', 'utf8');
  const store = createHistoryStore(file);
  expect((await store.list()).entries).toHaveLength(0);
  expect((await store.visit({ url: 'https://example.com/a', title: 'A' })).ok).toBe(true);
});
