/**
 * Dependency-free Markdown parser for the document outline.
 *
 * The suite ships as a single bundle inside DSH, where no npm package can be
 * resolved at runtime, so this module carries its own CommonMark/GFM subset
 * instead of importing micromark. It produces a small block/inline AST, the
 * flat heading list the outline renders, and the frontmatter split the built-in
 * preview also performs. Heading order and `id` values come from the same parse,
 * so the outline and the rendered document can never disagree.
 */

/** YAML frontmatter block, matching the built-in preview's splitter. */
export const FRONTMATTER_RE = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/u;

/**
 * @typedef {Object} Heading
 * @property {number} depth - 1..6.
 * @property {string} text - plain heading text.
 * @property {number} line - 1-based source line in the whole document.
 * @property {string} id - element id used for navigation.
 */

const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/u;
const FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*(.*)$/u;
const THEMATIC = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/u;
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/u;
const BULLET = /^( *)([-*+])([ \t]+|$)/u;
const ORDERED = /^( *)(\d{1,9})([.)])([ \t]+|$)/u;
const DELIMITER_ROW = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/u;
const BLOCKQUOTE = /^ {0,3}> ?/u;

/**
 * Split leading YAML frontmatter from a Markdown document.
 * @param {string} text - whole document.
 * @returns {{source: string, body: string, skippedLines: number} | undefined} parts, or undefined.
 */
export function splitFrontmatter(text) {
  const match = FRONTMATTER_RE.exec(String(text));
  if (match === null) return undefined;
  return {
    source: match[1] ?? '',
    body: String(text).slice(match[0].length),
    skippedLines: (match[0].match(/\n/gu) ?? []).length,
  };
}

/**
 * Read a line without its terminator.
 * @param {string} text - source text.
 * @param {number} start - line start offset.
 * @returns {string} the line.
 */
function lineAt(text, start) {
  const end = text.indexOf('\n', start);
  return end === -1 ? text.slice(start) : text.slice(start, end);
}

/**
 * Whether a line starts a block that interrupts a paragraph.
 * @param {string} line - candidate line.
 * @returns {boolean} true when the block parser must start a new block.
 */
function startsBlock(line) {
  return ATX.test(line) || FENCE.test(line) || THEMATIC.test(line) || BLOCKQUOTE.test(line)
    || BULLET.test(line) || ORDERED.test(line) || isTableStart(line, '');
}

/**
 * Whether two lines begin a GFM table.
 * @param {string} header - first line.
 * @param {string} delimiter - second line.
 * @returns {boolean} true for a header plus delimiter pair.
 */
function isTableStart(header, delimiter) {
  if (!header.includes('|')) return false;
  if (delimiter === '') return false;
  return DELIMITER_ROW.test(delimiter) && delimiter.includes('-');
}

/**
 * Split a table row into unescaped cells.
 * @param {string} row - source row.
 * @returns {string[]} trimmed cell sources.
 */
function splitRow(row) {
  let value = row.trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|') && !value.endsWith('\\|')) value = value.slice(0, -1);
  const cells = [];
  let current = '';
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '\\' && value[i + 1] === '|') { current += '|'; i += 1; continue; }
    if (ch === '|') { cells.push(current.trim()); current = ''; continue; }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Read one table cell's alignment.
 * @param {string} cell - delimiter cell.
 * @returns {'left' | 'center' | 'right' | undefined} alignment.
 */
function alignmentOf(cell) {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  if (left) return 'left';
  return undefined;
}

/**
 * Parse one inline run of Markdown.
 * @param {string} source - inline source.
 * @returns {Array<Record<string, unknown>>} inline nodes.
 */
export function parseInline(source) {
  const nodes = [];
  let buffer = '';
  let index = 0;
  const flush = () => {
    if (buffer !== '') { nodes.push({ type: 'text', value: buffer }); buffer = ''; }
  };
  const slice = () => source.slice(index);
  while (index < source.length) {
    const ch = source[index];
    if (ch === '\\' && index + 1 < source.length && /[\\`*_{}[\]()#+\-.!~|<>]/u.test(source[index + 1])) {
      buffer += source[index + 1];
      index += 2;
      continue;
    }
    if (ch === '\n') {
      const hard = / {2}$/u.test(buffer);
      buffer = buffer.replace(/ +$/u, '');
      flush();
      nodes.push(hard ? { type: 'break' } : { type: 'text', value: ' ' });
      index += 1;
      continue;
    }
    if (ch === '`') {
      const match = /^(`+)([\s\S]*?)\1/u.exec(slice());
      if (match !== null && !match[2].includes('\n\n')) {
        flush();
        nodes.push({ type: 'code', value: match[2].replace(/^ ([^\s])/u, '$1').replace(/([^\s]) $/u, '$1').replace(/\n/gu, ' ') });
        index += match[0].length;
        continue;
      }
    }
    if (ch === '!' && source[index + 1] === '[') {
      const link = readLink(source, index + 1);
      if (link !== null) {
        flush();
        nodes.push({ type: 'image', src: link.href, alt: plainText(parseInline(link.label)) });
        index = link.end;
        continue;
      }
    }
    if (ch === '[') {
      const link = readLink(source, index);
      if (link !== null) {
        flush();
        nodes.push({ type: 'link', href: link.href, children: parseInline(link.label) });
        index = link.end;
        continue;
      }
    }
    if (ch === '<') {
      const match = /^<((?:[a-z][a-z0-9+.-]*:)[^\s<>]*)>/iu.exec(slice());
      if (match !== null) {
        flush();
        nodes.push({ type: 'link', href: match[1], children: [{ type: 'text', value: match[1] }] });
        index += match[0].length;
        continue;
      }
    }
    if (ch === '*' || ch === '_' || ch === '~') {
      const emphasis = readEmphasis(source, index);
      if (emphasis !== null) {
        flush();
        nodes.push(emphasis.node);
        index = emphasis.end;
        continue;
      }
    }
    if ((ch === 'h' || ch === 'H') && (index === 0 || /[\s([]/u.test(source[index - 1]))) {
      const match = /^(?:https?):\/\/[^\s<>"']+/iu.exec(slice());
      if (match !== null) {
        const href = match[0].replace(/[.,;:!?)]+$/u, '');
        flush();
        nodes.push({ type: 'link', href, children: [{ type: 'text', value: href }] });
        index += href.length;
        continue;
      }
    }
    buffer += ch;
    index += 1;
  }
  flush();
  return nodes;
}

/**
 * Read one `[label](target)` link or image body.
 * @param {string} source - inline source.
 * @param {number} start - index of `[`.
 * @returns {{label: string, href: string, end: number} | null} link parts, or null.
 */
function readLink(source, start) {
  let depth = 0;
  let close = -1;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '\\') { i += 1; continue; }
    if (ch === '[') depth += 1;
    else if (ch === ']') { depth -= 1; if (depth === 0) { close = i; break; } }
  }
  if (close === -1 || source[close + 1] !== '(') return null;
  let paren = 0;
  let end = -1;
  for (let i = close + 1; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '\\') { i += 1; continue; }
    if (ch === '(') paren += 1;
    else if (ch === ')') { paren -= 1; if (paren === 0) { end = i; break; } }
    else if (ch === '\n') return null;
  }
  if (end === -1) return null;
  const target = source.slice(close + 2, end).trim();
  const href = /^<?([^\s>]*)>?(?:\s+(?:"[^"]*"|'[^']*'))?$/u.exec(target);
  return { label: source.slice(start + 1, close), href: href === null ? target : href[1], end: end + 1 };
}

/**
 * Read one emphasis span at `start`.
 * @param {string} source - inline source.
 * @param {number} start - index of the delimiter.
 * @returns {{node: Record<string, unknown>, end: number} | null} the node, or null.
 */
function readEmphasis(source, start) {
  const ch = source[start];
  const doubled = source[start + 1] === ch;
  const isDelete = ch === '~';
  if (isDelete && !doubled) return null;
  const marker = isDelete ? '~~' : doubled ? ch + ch : ch;
  const from = start + marker.length;
  if (from >= source.length) return null;
  let i = from;
  while (i < source.length) {
    if (source[i] === '\\') { i += 2; continue; }
    if (source.startsWith(marker, i)) {
      const inner = source.slice(from, i);
      if (inner.trim() === '') return null;
      const children = parseInline(inner);
      const type = isDelete ? 'del' : doubled ? 'strong' : 'em';
      return { node: { type, children }, end: i + marker.length };
    }
    i += 1;
  }
  return null;
}

/**
 * Read the plain text of inline nodes.
 * @param {Array<Record<string, unknown>>} nodes - inline nodes.
 * @returns {string} concatenated text.
 */
export function plainText(nodes) {
  let text = '';
  for (const node of nodes) {
    if (node.type === 'text' || node.type === 'code') text += String(node.value ?? '');
    else if (node.type === 'break') text += ' ';
    else if (node.type === 'image') text += String(node.alt ?? '');
    else if (Array.isArray(node.children)) text += plainText(/** @type {any} */ (node.children));
  }
  return text;
}

/**
 * Parse a Markdown document into blocks, headings, and frontmatter.
 * @param {string} text - whole document, frontmatter included.
 * @returns {{blocks: Array<Record<string, unknown>>, headings: Heading[], frontmatter: string | undefined}} parsed document.
 */
export function parseMarkdown(text) {
  const split = splitFrontmatter(text);
  const body = split === undefined ? String(text) : split.body;
  const lineOffset = split === undefined ? 0 : split.skippedLines;
  const counter = { value: 0 };
  const blocks = parseBlocks(body.replace(/\r\n?/gu, '\n'), lineOffset, counter);
  const headings = [];
  collectHeadings(blocks, headings);
  return { blocks, headings, frontmatter: split === undefined ? undefined : split.source };
}

/**
 * Walk blocks in document order and collect every heading.
 * @param {Array<Record<string, unknown>>} blocks - parsed blocks.
 * @param {Heading[]} into - collected headings.
 * @returns {void}
 */
function collectHeadings(blocks, into) {
  for (const block of blocks) {
    if (block.type === 'heading') {
      into.push({ depth: Number(block.depth), text: String(block.text), line: Number(block.line), id: String(block.id) });
      continue;
    }
    if (Array.isArray(block.children)) collectHeadings(/** @type {any} */ (block.children), into);
    if (Array.isArray(block.items)) {
      for (const item of /** @type {any[]} */ (block.items)) collectHeadings(item.children, into);
    }
  }
}

/**
 * Parse a block sequence.
 * @param {string} text - block source without frontmatter.
 * @param {number} lineOffset - lines consumed by frontmatter.
 * @param {{value: number}} counter - heading id counter.
 * @returns {Array<Record<string, unknown>>} blocks.
 */
function parseBlocks(text, lineOffset, counter) {
  const blocks = [];
  const lines = text.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i += 1; continue; }

    const fence = FENCE.exec(line);
    if (fence !== null) {
      const marker = fence[1];
      const indent = line.length - line.trimStart().length;
      const collected = [];
      i += 1;
      while (i < lines.length) {
        const candidate = lines[i];
        const closing = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}[ \\t]*$', 'u');
        if (closing.test(candidate)) { i += 1; break; }
        collected.push(candidate.slice(Math.min(indent, candidate.length - candidate.trimStart().length)));
        i += 1;
      }
      blocks.push({ type: 'code', lang: fence[2].trim().split(/\s+/u)[0] ?? '', value: collected.join('\n') });
      continue;
    }

    const atx = ATX.exec(line);
    if (atx !== null) {
      const raw = (atx[2] ?? '').replace(/[ \t]+#+[ \t]*$/u, '').trim();
      counter.value += 1;
      blocks.push({
        type: 'heading', depth: atx[1].length, id: `dshss-h${counter.value}`,
        children: parseInline(raw), text: plainText(parseInline(raw)).trim(), line: i + 1 + lineOffset,
      });
      i += 1;
      continue;
    }

    if (THEMATIC.test(line)) { blocks.push({ type: 'hr' }); i += 1; continue; }

    if (BLOCKQUOTE.test(line)) {
      const collected = [];
      while (i < lines.length && BLOCKQUOTE.test(lines[i])) {
        collected.push(lines[i].replace(BLOCKQUOTE, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', children: parseBlocks(collected.join('\n'), lineOffset, counter) });
      continue;
    }

    const bullet = BULLET.exec(line);
    const ordered = ORDERED.exec(line);
    if (bullet !== null || ordered !== null) {
      const parsed = readList(lines, i, lineOffset, counter);
      blocks.push(parsed.block);
      i = parsed.next;
      continue;
    }

    if (i + 1 < lines.length && isTableStart(line, lines[i + 1])) {
      const header = splitRow(line).map(cell => parseInline(cell));
      const align = splitRow(lines[i + 1]).map(alignmentOf);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim() !== '' && lines[i].includes('|')) {
        rows.push(splitRow(lines[i]).map(cell => parseInline(cell)));
        i += 1;
      }
      blocks.push({ type: 'table', align, header, rows });
      continue;
    }

    const setextNext = i + 1 < lines.length ? SETEXT.exec(lines[i + 1]) : null;
    if (setextNext !== null && !startsBlock(line)) {
      const raw = line.trim();
      counter.value += 1;
      blocks.push({
        type: 'heading', depth: setextNext[1][0] === '=' ? 1 : 2, id: `dshss-h${counter.value}`,
        children: parseInline(raw), text: plainText(parseInline(raw)).trim(), line: i + 1 + lineOffset,
      });
      i += 2;
      continue;
    }

    const paragraph = [line];
    i += 1;
    while (i < lines.length && lines[i].trim() !== '' && !startsBlock(lines[i])) {
      if (i + 1 < lines.length && SETEXT.test(lines[i + 1]) && /^ {0,3}(=+|-+)[ \t]*$/u.test(lines[i + 1])) break;
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n').replace(/^[ \t]+/u, '')) });
  }
  return blocks;
}

/**
 * Read one list, including nested items and continuation lines.
 * @param {string[]} lines - all lines.
 * @param {number} start - index of the first item line.
 * @param {number} lineOffset - lines consumed by frontmatter.
 * @param {{value: number}} counter - heading id counter.
 * @returns {{block: Record<string, unknown>, next: number}} the list block and the next line index.
 */
function readList(lines, start, lineOffset, counter) {
  const first = lines[start];
  const orderedMatch = ORDERED.exec(first);
  const ordered = orderedMatch !== null;
  const markerIndent = (ordered ? orderedMatch[1] : BULLET.exec(first)[1]).length;
  const marker = ordered ? orderedMatch[3] : (BULLET.exec(first)[2] ?? '-');
  const items = [];
  const itemIndent = markerIndent + 1;
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    const bullet = BULLET.exec(line);
    const numbered = ORDERED.exec(line);
    const sameKind = ordered ? numbered !== null : bullet !== null;
    const indent = ordered ? (numbered === null ? -1 : numbered[1].length) : (bullet === null ? -1 : bullet[1].length);
    if (!sameKind || indent !== markerIndent || (ordered && Number(numbered[2]) > 999999999)) break;
    if (!ordered && bullet !== null && bullet[2] !== marker && markerIndent === 0) break;
    const prefix = ordered ? numbered[0] : bullet[0];
    const collected = [line.slice(prefix.length)];
    i += 1;
    while (i < lines.length) {
      const next = lines[i];
      if (next.trim() === '') {
        const after = lines[i + 1];
        if (after === undefined) break;
        if (after.trim() === '' || /^ {0,3}(\S)/u.test(after) === false) { collected.push(''); i += 1; continue; }
        if (BULLET.test(after) || ORDERED.test(after)) break;
        collected.push(''); i += 1; continue;
      }
      const lead = next.length - next.trimStart().length;
      if (lead > markerIndent) { collected.push(next.slice(Math.min(itemIndent + markerIndent, lead))); i += 1; continue; }
      break;
    }
    const task = /^\[([ xX])\][ \t]/u.exec(collected[0]);
    if (task !== null) collected[0] = collected[0].slice(task[0].length);
    const children = parseBlocks(collected.join('\n'), lineOffset, counter);
    if (task !== null) {
      const firstBlock = children[0];
      if (firstBlock !== undefined && firstBlock.type === 'paragraph') firstBlock.task = task[1] !== ' ';
    }
    items.push({ children });
  }
  return { block: { type: 'list', ordered, start: ordered ? Number(orderedMatch[2]) : 1, items }, next: i };
}
