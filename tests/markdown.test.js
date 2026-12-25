/** Markdown parser tests: the outline and the document must agree on heading order, text and anchors. */
import { test, expect } from 'bun:test';
import { parseMarkdown, plainText, splitFrontmatter } from '../src/shared/markdown.js';

test('headings keep document order, depth, text and stable ids', () => {
  const { headings } = parseMarkdown('# One\n\nbody\n\n## Two\n\n### Three\n');
  expect(headings.map((heading) => heading.depth)).toEqual([1, 2, 3]);
  expect(headings.map((heading) => heading.text)).toEqual(['One', 'Two', 'Three']);
  expect(headings.map((heading) => heading.id)).toEqual(['dshss-h1', 'dshss-h2', 'dshss-h3']);
  expect(headings.map((heading) => heading.line)).toEqual([1, 5, 7]);
});

test('heading ids are unique even when the text repeats', () => {
  const { headings } = parseMarkdown('## Same\n\n## Same\n');
  expect(headings[0].id).not.toBe(headings[1].id);
});

test('frontmatter is split off and line numbers stay true to the file', () => {
  const source = '---\ntitle: Note\ntags: [a]\n---\n\n# First\n';
  const { headings, frontmatter } = parseMarkdown(source);
  expect(frontmatter).toContain('title: Note');
  expect(headings).toHaveLength(1);
  expect(headings[0].line).toBe(6);
});

test('a hash inside a fenced code block is not a heading', () => {
  const { headings, blocks } = parseMarkdown('# Real\n\n```bash\n# comment\n```\n');
  expect(headings).toHaveLength(1);
  expect(blocks.some((block) => block.type === 'code' && block.lang === 'bash')).toBe(true);
});

test('setext headings are recognized', () => {
  const { headings } = parseMarkdown('Title\n=====\n\nSub\n---\n');
  expect(headings.map((heading) => heading.depth)).toEqual([1, 2]);
});

test('tables, lists and task items survive parsing', () => {
  const source = [
    '| a | b |',
    '| :- | -: |',
    '| 1 | 2 |',
    '',
    '- [x] done',
    '- [ ] todo',
    '',
    '1. first',
    '2. second',
  ].join('\n');
  const { blocks } = parseMarkdown(source);
  const table = blocks.find((block) => block.type === 'table');
  expect(table).toBeDefined();
  expect(table.align).toEqual(['left', 'right']);
  expect(table.rows).toHaveLength(1);
  const bullet = blocks.find((block) => block.type === 'list' && block.ordered === false);
  expect(bullet.items.map((item) => item.children[0].task)).toEqual([true, false]);
  const ordered = blocks.find((block) => block.type === 'list' && block.ordered === true);
  expect(ordered.items).toHaveLength(2);
});

test('inline text is reduced to the heading label', () => {
  const { headings } = parseMarkdown('## `code` and **bold**\n');
  expect(headings[0].text).toBe('code and bold');
  expect(plainText([{ type: 'text', value: 'a' }, { type: 'strong', children: [{ type: 'text', value: 'b' }] }])).toBe('ab');
});

test('text without frontmatter reports none', () => {
  expect(splitFrontmatter('# x\n')).toBeUndefined();
});
