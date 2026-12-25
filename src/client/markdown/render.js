/**
 * AST → React elements for the outline-aware Markdown view.
 *
 * Headings keep the ids the parser assigned, so the outline can scroll to them
 * and the scroll observer can highlight the section the reader is inside.
 */
import * as React from 'react';

const h = React.createElement;

/**
 * @param {any} props - `{ source, labels }`.
 * @returns {React.ReactElement} the frontmatter box.
 */
function FrontmatterBox({ source }) {
  return h(
    'div',
    { className: 'dshss-md-frontmatter' },
    h('pre', null, source),
  );
}

/**
 * A fenced code block with a copy control.
 * @param {any} props - `{ lang, value, wrap, labels }`.
 * @returns {React.ReactElement} the block.
 */
function CodeBlock({ lang, value, wrap, labels }) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return h(
    'div',
    { className: 'dshss-md-code' },
    h(
      'div',
      { className: 'dshss-md-codeBar' },
      h('span', { className: 'dshss-md-lang' }, lang || 'text'),
      h(
        'button',
        {
          type: 'button',
          className: 'dshss-md-copy',
          onClick: () => {
            const write = navigator.clipboard && navigator.clipboard.writeText
              ? navigator.clipboard.writeText(value)
              : Promise.reject(new Error('clipboard'));
            write.then(() => setCopied(true), () => setCopied(false));
          },
        },
        copied ? labels('markdown.copied') : labels('markdown.copy'),
      ),
    ),
    h('pre', { className: wrap ? 'dshss-md-pre dshss-md-pre-wrap' : 'dshss-md-pre' }, h('code', null, value)),
  );
}

/**
 * Render inline nodes.
 * @param {Array<any>} nodes - inline AST.
 * @param {(destination: string) => string | undefined} imageUrl - image resolver.
 * @returns {Array<any>} React children.
 */
function inline(nodes, imageUrl) {
  return nodes.map((node, index) => {
    const key = `i${index}`;
    switch (node.type) {
      case 'code':
        return h('code', { key, className: 'dshss-md-ic' }, node.value);
      case 'strong':
        return h('strong', { key }, inline(node.children, imageUrl));
      case 'em':
        return h('em', { key }, inline(node.children, imageUrl));
      case 'del':
        return h('del', { key }, inline(node.children, imageUrl));
      case 'link':
        return h(
          'a',
          { key, href: node.href, target: '_blank', rel: 'noreferrer noopener' },
          inline(node.children, imageUrl),
        );
      case 'image': {
        const resolved = imageUrl(String(node.src));
        if (resolved === undefined) {
          return h('a', { key, href: String(node.src), target: '_blank', rel: 'noreferrer noopener', className: 'dshss-md-imgLink' }, node.alt || String(node.src));
        }
        return h('img', { key, src: resolved, alt: node.alt, loading: 'lazy', className: 'dshss-md-img' });
      }
      case 'break':
        return h('br', { key });
      default:
        return node.value;
    }
  });
}

/**
 * Render block nodes.
 * @param {Array<any>} blocks - block AST.
 * @param {any} options - `{ labels, wrap, imageUrl, activeId }`.
 * @returns {Array<any>} React children.
 */
export function renderBlocks(blocks, options) {
  const { labels, wrap, imageUrl, activeId } = options;
  return blocks.map((block, index) => {
    const key = `b${index}`;
    switch (block.type) {
      case 'heading': {
        const active = activeId !== undefined && activeId === block.id;
        return h(
          `h${block.depth}`,
          {
            key,
            id: block.id,
            className: active ? 'dshss-md-heading dshss-md-heading-active' : 'dshss-md-heading',
          },
          inline(block.children, imageUrl),
        );
      }
      case 'paragraph': {
        const children = inline(block.children, imageUrl);
        if (block.task === true || block.task === false) {
          return h(
            'p',
            { key, className: 'dshss-md-task' },
            h('span', { className: block.task ? 'dshss-md-box dshss-md-box-on' : 'dshss-md-box', 'aria-hidden': 'true' }, block.task ? '✓' : ''),
            children,
          );
        }
        return h('p', { key }, children);
      }
      case 'code':
        return h(CodeBlock, { key, lang: block.lang, value: block.value, wrap, labels });
      case 'list': {
        const items = block.items.map((item, itemIndex) => h('li', { key: `li${itemIndex}` }, renderBlocks(item.children, options)));
        return h(block.ordered ? 'ol' : 'ul', { key, start: block.ordered && block.start !== 1 ? block.start : undefined }, items);
      }
      case 'blockquote':
        return h('blockquote', { key }, renderBlocks(block.children, options));
      case 'hr':
        return h('hr', { key });
      case 'table':
        return h(
          'div',
          { key, className: 'dshss-md-tableWrap' },
          h(
            'table',
            null,
            h('thead', null, h('tr', null, block.header.map((cell, cellIndex) => h(
              'th',
              { key: `h${cellIndex}`, style: block.align[cellIndex] === undefined ? undefined : { textAlign: block.align[cellIndex] } },
              inline(cell, imageUrl),
            )))),
            h('tbody', null, block.rows.map((row, rowIndex) => h(
              'tr',
              { key: `r${rowIndex}` },
              row.map((cell, cellIndex) => h(
                'td',
                { key: `c${cellIndex}`, style: block.align[cellIndex] === undefined ? undefined : { textAlign: block.align[cellIndex] } },
                inline(cell, imageUrl),
              )),
            ))),
          ),
        );
      default:
        return null;
    }
  });
}

export { FrontmatterBox };
