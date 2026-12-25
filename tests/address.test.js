/** File-address tests: the start page names a typed path one of two ways. */
import { test, expect } from 'bun:test';
import {
  absoluteFileAddress,
  fileAddressFor,
  normalizePath,
  parseSessionFileAddress,
  sessionFileAddress,
} from '../src/shared/address.js';

test('a session address encodes the id and every path segment', () => {
  expect(sessionFileAddress('s 1', 'docs/a b.md')).toBe('dsh-resource://file/session/s%201/docs/a%20b.md');
});

test('an absolute address keeps the drive letter literal and encodes the rest', () => {
  expect(absoluteFileAddress('E:\\deepseek项目\\README.md'))
    .toBe('dsh-resource://file/absolute/E:/deepseek%E9%A1%B9%E7%9B%AE/README.md');
  expect(absoluteFileAddress('/home/u/notes.md')).toBe('dsh-resource://file/absolute/home/u/notes.md');
});

test('a UNC absolute address keeps one empty first segment', () => {
  expect(absoluteFileAddress('\\\\server\\share\\a.md')).toBe('dsh-resource://file/absolute//server/share/a.md');
});

test('a typed path picks the scope its own syntax asks for', () => {
  expect(fileAddressFor('s1', 'D:/work/a.md')).toBe('dsh-resource://file/absolute/D:/work/a.md');
  expect(fileAddressFor('s1', '\\\\server\\share\\a.md')).toBe('dsh-resource://file/absolute//server/share/a.md');
  expect(fileAddressFor('s1', '.\\docs\\a.md')).toBe('dsh-resource://file/session/s1/docs/a.md');
});

test('a session address round-trips back to its parts', () => {
  const address = sessionFileAddress('abc', 'docs/a b.md');
  expect(parseSessionFileAddress(address)).toEqual({ sessionId: 'abc', path: 'docs/a b.md' });
});

test('a non-session address is not parsed as a session one', () => {
  expect(parseSessionFileAddress('dsh-resource://file/absolute/D:/a.md')).toBeUndefined();
  expect(parseSessionFileAddress('https://example.com/')).toBeUndefined();
});

test('normalizePath folds dot segments but keeps the root and the drive', () => {
  expect(normalizePath('docs/./a/../b.md')).toBe('docs/b.md');
  expect(normalizePath('D:/work/../x.md')).toBe('D:/x.md');
  expect(normalizePath('/a/../../b.md')).toBe('/b.md');
});
