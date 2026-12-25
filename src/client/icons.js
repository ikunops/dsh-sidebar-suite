/** Inline SVG icons for the sidebar suite (own artwork, currentColor). */
import * as React from 'react';

const h = React.createElement;

/**
 * @param {Array<[string, string, string?]>} shapes - [tag, attrs, children?]
 * @returns {React.ComponentType<{size?: number}>} icon component.
 */
function makeIcon(shapes) {
  function Icon(props) {
    const size = props?.size ?? 16;
    return h(
      'svg',
      {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block', flex: '0 0 auto' },
      },
      ...shapes.map(([tag, attrs], index) => h(tag, { key: index, ...attrs })),
    );
  }
  return Icon;
}

export const IconBack = makeIcon([['path', { d: 'M10 3.2 5.2 8 10 12.8' }]]);
export const IconForward = makeIcon([['path', { d: 'M6 3.2 10.8 8 6 12.8' }]]);
export const IconReload = makeIcon([
  ['path', { d: 'M13 8a5 5 0 1 1-1.6-3.7' }],
  ['path', { d: 'M13 2.6V5.4h-2.8' }],
]);
export const IconGo = makeIcon([
  ['path', { d: 'M2.8 8h10' }],
  ['path', { d: 'M8.8 4 12.8 8l-4 4' }],
]);
export const IconHistory = makeIcon([
  ['path', { d: 'M2.4 8a5.6 5.6 0 1 0 1.7-4' }],
  ['path', { d: 'M2.4 3.2v3h3' }],
  ['path', { d: 'M8 4.8V8l2.2 1.4' }],
]);
export const IconExternal = makeIcon([
  ['path', { d: 'M6.2 3.2h6.6v6.6' }],
  ['path', { d: 'M12.8 3.2 6.6 9.4' }],
  ['path', { d: 'M12.4 9.6v2.6a1 1 0 0 1-1 1H3.8a1 1 0 0 1-1-1V4.6a1 1 0 0 1 1-1h2.6' }],
]);
export const IconGlobe = makeIcon([
  ['circle', { cx: 8, cy: 8, r: 5.6 }],
  ['path', { d: 'M2.6 8h10.8' }],
  ['path', { d: 'M8 2.4c1.5 1.5 2.2 3.4 2.2 5.6S9.5 12.1 8 13.6C6.5 12.1 5.8 10.2 5.8 8S6.5 3.9 8 2.4Z' }],
]);
export const IconFile = makeIcon([
  ['path', { d: 'M9.2 2.4H4.6a1 1 0 0 0-1 1v9.2a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1V5.6Z' }],
  ['path', { d: 'M9.2 2.4v3.2h3.2' }],
  ['path', { d: 'M5.8 7.8h4.4' }],
  ['path', { d: 'M5.8 10.2h3' }],
]);
export const IconToc = makeIcon([
  ['path', { d: 'M2.6 4h2.2' }],
  ['path', { d: 'M7 4h6.4' }],
  ['path', { d: 'M2.6 8h2.2' }],
  ['path', { d: 'M7 8h6.4' }],
  ['path', { d: 'M2.6 12h2.2' }],
  ['path', { d: 'M7 12h6.4' }],
]);
export const IconTrash = makeIcon([
  ['path', { d: 'M3 4.6h10' }],
  ['path', { d: 'M6.2 4.4V3.2a.8.8 0 0 1 .8-.8h2a.8.8 0 0 1 .8.8v1.2' }],
  ['path', { d: 'M4.2 4.6 4.8 13a.8.8 0 0 0 .8.7h4.8a.8.8 0 0 0 .8-.7l.6-8.4' }],
  ['path', { d: 'M6.6 7v4.2' }],
  ['path', { d: 'M9.4 7v4.2' }],
]);
export const IconSearch = makeIcon([
  ['circle', { cx: 7, cy: 7, r: 4.2 }],
  ['path', { d: 'M10.2 10.2 13.4 13.4' }],
]);
export const IconClose = makeIcon([
  ['path', { d: 'M4 4l8 8' }],
  ['path', { d: 'M12 4l-8 8' }],
]);
export const IconRefresh = makeIcon([
  ['path', { d: 'M13 8a5 5 0 1 1-1.6-3.7' }],
  ['path', { d: 'M13 2.6V5.4h-2.8' }],
]);
export const IconClock = makeIcon([
  ['circle', { cx: 8, cy: 8, r: 5.6 }],
  ['path', { d: 'M8 4.8V8l2.2 1.4' }],
]);
