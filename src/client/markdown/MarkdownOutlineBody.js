/**
 * Document preview body: rendered Markdown plus a heading outline rail.
 *
 * Registered under the suite's own document-preview id for `.md`, so the outline
 * and the content it addresses are always the same render pass — a click scrolls
 * a heading this component created, never a second parse that could have drifted.
 */
import * as React from 'react';
import { parseMarkdown } from '../../shared/markdown.js';
import { markdownImageUrl } from './pathImages.js';
import { renderBlocks, FrontmatterBox } from './render.js';
import { CSS } from '../styles.js';

const OUTLINE_STORAGE_KEY = 'dsh-sidebar-suite.outline.v1';

/**
 * Read the persisted outline visibility.
 * @returns {boolean} whether the outline starts open.
 */
function readOutlineOpen() {
  try {
    return window.localStorage.getItem(OUTLINE_STORAGE_KEY) !== 'closed';
  } catch {
    // Storage can be unavailable (private mode); showing the outline is the useful default.
    return true;
  }
}

/**
 * Persist the outline visibility.
 * @param {boolean} open - new visibility.
 */
function writeOutlineOpen(open) {
  try {
    window.localStorage.setItem(OUTLINE_STORAGE_KEY, open ? 'open' : 'closed');
  } catch {
    // Persistence is a convenience; a failed write must not break the view.
  }
}

/**
 * Nest flat headings into a tree the rail can render with indentation.
 * @param {Array<{ depth: number, id: string, text: string }>} headings - document order.
 * @returns {Array<any>} root level nodes.
 */
function buildTree(headings) {
  const root = { depth: 0, children: [] };
  const stack = [root];
  for (const heading of headings) {
    while (stack.length > 1 && stack[stack.length - 1].depth >= heading.depth) stack.pop();
    const node = { heading, children: [] };
    stack[stack.length - 1].children.push(node);
    stack.push(node);
  }
  return root.children;
}

/**
 * One outline entry and its nested children.
 * @param {any} props - `{ node, activeId, onJump }`.
 * @returns {React.ReactElement} the entry.
 */
function OutlineNode({ node, activeId, onJump }) {
  const heading = node.heading;
  return React.createElement(
    'li',
    { className: 'dshss-md-railItem' },
    React.createElement(
      'button',
      {
        type: 'button',
        className: activeId === heading.id ? 'dshss-md-railLink dshss-md-railLink-active' : 'dshss-md-railLink',
        style: { paddingLeft: `${8 + Math.max(0, heading.depth - 1) * 12}px` },
        title: heading.text,
        onClick: () => onJump(heading.id),
      },
      heading.text,
    ),
    node.children.length === 0
      ? null
      : React.createElement(
          'ul',
          { className: 'dshss-md-railList' },
          node.children.map((child) => React.createElement(OutlineNode, {
            key: child.heading.id,
            node: child,
            activeId,
            onJump,
          })),
        ),
  );
}

/**
 * The `md` document body.
 * @param {any} props - `{ content, resourceAddress, useResource, wrap, t }`.
 * @returns {React.ReactElement | null} the view.
 */
export function MarkdownOutlineBody(props) {
  const t = props.t;
  const [open, setOpen] = React.useState(readOutlineOpen);
  const [activeId, setActiveId] = React.useState(undefined);
  const [narrow, setNarrow] = React.useState(false);
  const scrollRef = React.useRef(null);
  const content = props.content;
  const text = content !== undefined && content.kind === 'text' ? content.text : '';
  const parsed = React.useMemo(() => parseMarkdown(text), [text]);
  const resource = props.useResource === undefined ? undefined : props.useResource(props.resourceAddress);
  const absolutePath = resource === undefined || resource.value === undefined
    ? undefined
    : resource.value.absolutePath;
  const imageUrl = React.useCallback(
    (destination) => markdownImageUrl(document.baseURI, absolutePath, destination),
    [absolutePath],
  );
  const labels = React.useCallback(
    (key) => (t === undefined ? key : t(key)),
    [t],
  );

  React.useEffect(() => {
    const host = scrollRef.current;
    if (host === null || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((records) => {
      const width = records[0] === undefined ? host.clientWidth : records[0].contentRect.width;
      setNarrow(width < 620);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    const host = scrollRef.current;
    if (host === null || parsed.headings.length === 0) {
      setActiveId(undefined);
      return undefined;
    }
    // The tab owns the scrollport; observing against it keeps the highlight right when the
    // preview scrolls inside a container instead of the window.
    const scrollport = props.scrollportRef;
    const root = scrollport !== null && typeof scrollport === 'object' && scrollport.current instanceof Element
      ? scrollport.current
      : null;
    const headings = Array.from(host.querySelectorAll('.dshss-md-heading'));
    const seen = new Map();
    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records) seen.set(record.target.id, record.isIntersecting);
        const first = headings.find((element) => seen.get(element.id) === true);
        setActiveId(first === undefined ? undefined : first.id);
      },
      { root, rootMargin: '0px 0px -70% 0px', threshold: [0, 1] },
    );
    for (const element of headings) observer.observe(element);
    return () => observer.disconnect();
  }, [parsed, props.scrollportRef]);

  /**
   * Scroll one heading into view inside this view only.
   * @param {string} id - heading id assigned by the parser.
   */
  const jump = React.useCallback((id) => {
    const host = scrollRef.current;
    if (host === null) return;
    const target = host.querySelector(`[id="${id}"]`);
    if (target === null) return;
    target.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setActiveId(id);
  }, []);

  if (content === undefined || content.kind !== 'text') return null;

  const tree = buildTree(parsed.headings);
  const shellClass = [
    'dshss-md-shell',
    open ? '' : 'dshss-md-shell-closed',
    narrow ? 'dshss-md-shell-narrow' : '',
  ].filter(Boolean).join(' ');
  return React.createElement(
    'div',
    { className: 'dshss-md-host', ref: scrollRef },
    React.createElement('style', null, CSS),
    React.createElement(
      'div',
      { className: shellClass },
      React.createElement(
        'nav',
        { className: 'dshss-md-rail', 'aria-label': labels('markdown.outline') },
        React.createElement(
          'div',
          { className: 'dshss-md-railHead' },
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'dshss-md-railToggle',
              'aria-expanded': open,
              title: labels(open ? 'markdown.collapse' : 'markdown.expand'),
              onClick: () => {
                const next = !open;
                setOpen(next);
                writeOutlineOpen(next);
              },
            },
            React.createElement('span', null, labels('markdown.outline')),
            React.createElement('span', { className: 'dshss-md-railCount' }, String(parsed.headings.length)),
          ),
        ),
        open && tree.length === 0
          ? React.createElement('p', { className: 'dshss-md-railEmpty' }, labels('markdown.noHeadings'))
          : null,
        open && tree.length > 0
          ? React.createElement(
              'ul',
              { className: 'dshss-md-railList dshss-md-railRoot' },
              tree.map((node) => React.createElement(OutlineNode, {
                key: node.heading.id,
                node,
                activeId,
                onJump: jump,
              })),
            )
          : null,
      ),
      React.createElement(
        'article',
        { className: props.wrap === true ? 'dshss-md-body dshss-md-body-wrap' : 'dshss-md-body' },
        parsed.frontmatter === undefined
          ? null
          : React.createElement(FrontmatterBox, { source: parsed.frontmatter }),
        renderBlocks(parsed.blocks, { labels, wrap: props.wrap === true, imageUrl, activeId }),
      ),
    ),
  );
}
