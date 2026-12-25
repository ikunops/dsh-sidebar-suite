/** Address-bar policy tests: the suite must accept and refuse exactly what the built-in browser does. */
import { test, expect } from 'bun:test';
import { MAX_BROWSER_URL_LENGTH, parseBrowserAddress, titleFromUrl } from '../src/shared/url.js';

test('an empty address is refused as empty', () => {
  expect(parseBrowserAddress('   ')).toEqual({ ok: false, reason: 'empty' });
});

test('a bare host is completed to https', () => {
  const result = parseBrowserAddress('example.com');
  expect(result.ok).toBe(true);
  expect(result.target.url).toBe('https://example.com/');
  expect(result.target.kind).toBe('https');
  expect(result.target.title).toBe('example.com');
});

test('an explicit http scheme is kept', () => {
  const result = parseBrowserAddress('http://127.0.0.1:65005/x?y=1');
  expect(result.ok).toBe(true);
  expect(result.target.kind).toBe('http');
  expect(result.target.url).toBe('http://127.0.0.1:65005/x?y=1');
});

test('embedded credentials are refused', () => {
  expect(parseBrowserAddress('https://user:secret@example.com/')).toEqual({ ok: false, reason: 'credentials' });
});

test('non-http schemes are refused', () => {
  expect(parseBrowserAddress('javascript:alert(1)')).toEqual({ ok: false, reason: 'protocol' });
  expect(parseBrowserAddress('file:///C:/x.md')).toEqual({ ok: false, reason: 'protocol' });
  expect(parseBrowserAddress('ftp://example.com/')).toEqual({ ok: false, reason: 'protocol' });
});

test('the application origin cannot be loaded inside the sidebar browser', () => {
  expect(parseBrowserAddress('http://127.0.0.1:65005/', 'http://127.0.0.1:65005/')).toEqual({
    ok: false,
    reason: 'application-origin',
  });
  expect(parseBrowserAddress('https://example.com/', 'http://127.0.0.1:65005/').ok).toBe(true);
});

test('an over-long address is refused as invalid', () => {
  const long = `https://example.com/${'a'.repeat(MAX_BROWSER_URL_LENGTH)}`;
  expect(parseBrowserAddress(long)).toEqual({ ok: false, reason: 'invalid' });
});

test('titleFromUrl falls back to the raw text', () => {
  expect(titleFromUrl('https://example.com/a')).toBe('example.com');
  expect(titleFromUrl('not a url')).toBe('not a url');
});
