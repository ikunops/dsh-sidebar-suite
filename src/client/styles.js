/** Styles for the sidebar suite. Rendered by components so unmounting removes them. */

export const CSS = `
.dshss-root { position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; min-width: 0; color: var(--dsw-alias-label-primary); font-family: var(--dsw-font, system-ui, -apple-system, "Segoe UI", sans-serif); font-size: 13px; line-height: 1.5; }
.dshss-toolbar { display: flex; align-items: center; gap: 4px; padding: 5px 6px; flex: 0 0 auto; min-height: 38px; box-sizing: border-box; border-bottom: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2)); background: var(--dsw-alias-bg-base, transparent); }
.dshss-tool { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; flex: 0 0 auto; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dshss-tool:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); color: var(--dsw-alias-label-primary); }
.dshss-tool:disabled { opacity: 0.4; cursor: default; }
.dshss-tool:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-tool[aria-pressed="true"] { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-addressBox { display: flex; align-items: center; flex: 1 1 auto; min-width: 0; gap: 2px; }
.dshss-address { flex: 1 1 auto; min-width: 0; height: 28px; box-sizing: border-box; padding: 0 8px; font: var(--dsw-font-xxs-12, 12px/1.4 system-ui, sans-serif); color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.25)); border-radius: var(--dsw-radius-sm, 6px); outline: none; }
.dshss-address:focus { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-address::placeholder { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-banner { flex: 0 0 auto; padding: 6px 10px; font-size: 12px; line-height: 1.4; color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-bg-layer-1, transparent); border-bottom: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2)); }
.dshss-banner-info { color: var(--dsw-alias-label-secondary); }
.dshss-content { position: relative; display: flex; flex: 1 1 auto; min-height: 0; min-width: 0; background: var(--dsw-alias-bg-base, transparent); }
.dshss-viewport { display: flex; flex: 1 1 auto; min-height: 0; min-width: 0; }
.dshss-viewport > .dshss-webview { display: flex; flex: 1 1 auto; width: 100%; height: 100%; min-width: 0; min-height: 0; border: 0; background: transparent; -webkit-app-region: no-drag; }
.dshss-viewport > .dshss-iframe { display: flex; flex: 1 1 auto; width: 100%; height: 100%; min-width: 0; min-height: 0; border: 0; background: #fff; }
html:has([data-dockkit-pointer]) .dshss-webview { pointer-events: none; }
.dshss-placeholder { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 13px; pointer-events: none; text-align: center; }
.dshss-history-drawer { position: absolute; z-index: 20; top: 42px; right: 6px; width: min(340px, calc(100% - 12px)); max-height: min(65%, 460px); display: flex; flex-direction: column; overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.3)); border-radius: var(--dsw-radius-md, 10px); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base))); box-shadow: 0 8px 24px rgba(0,0,0,0.18); color: var(--dsw-alias-label-primary); }
.dshss-drawer-head { display: flex; align-items: center; gap: 4px; padding: 6px 8px 6px 10px; flex: 0 0 auto; border-bottom: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2)); }
.dshss-drawer-title { flex: 1 1 auto; min-width: 0; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dshss-drawer-search { display: flex; align-items: center; gap: 6px; padding: 6px 10px; flex: 0 0 auto; }
.dshss-drawer-search input { flex: 1 1 auto; min-width: 0; height: 26px; box-sizing: border-box; padding: 0 8px; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.25)); border-radius: var(--dsw-radius-sm, 6px); outline: none; }
.dshss-drawer-search input:focus { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-drawer-list { list-style: none; margin: 0; padding: 4px; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
.dshss-drawer-row { display: flex; align-items: center; gap: 2px; border-radius: var(--dsw-radius-sm, 6px); }
.dshss-drawer-row:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); }
.dshss-drawer-open { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: inherit; text-align: left; cursor: pointer; font: inherit; }
.dshss-drawer-open:hover { background: transparent; }
.dshss-drawer-open:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-entry-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--dsw-alias-label-primary); }
.dshss-entry-url { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-entry-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-drawer-foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 10px; flex: 0 0 auto; border-top: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2)); }
.dshss-drawer-empty { padding: 20px 10px; text-align: center; font-size: 12px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-link-btn { border: 0; background: transparent; padding: 2px 4px; font-size: 12px; font-family: inherit; color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); cursor: pointer; border-radius: var(--dsw-radius-sm, 6px); }
.dshss-link-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); }
.dshss-link-btn:disabled { opacity: 0.5; cursor: default; }
.dshss-page { position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; min-width: 0; color: var(--dsw-alias-label-primary); font-family: var(--dsw-font, system-ui, -apple-system, "Segoe UI", sans-serif); font-size: 13px; line-height: 1.5; }
.dshss-page-head { display: flex; align-items: center; gap: 4px; padding: 10px 12px 8px; flex: 0 0 auto; }
.dshss-page-title { font-size: 14px; font-weight: 600; flex: 0 0 auto; color: var(--dsw-alias-label-primary); }
.dshss-spacer { flex: 1 1 auto; min-width: 0; }
.dshss-page-search { display: flex; align-items: center; gap: 6px; padding: 0 12px 8px; flex: 0 0 auto; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-page-search input { flex: 1 1 auto; min-width: 0; height: 30px; box-sizing: border-box; padding: 0 9px; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.25)); border-radius: var(--dsw-radius-sm, 6px); outline: none; }
.dshss-page-search input:focus { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-page-list { list-style: none; margin: 0; padding: 4px 6px 12px; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
.dshss-page-row { display: flex; align-items: center; gap: 2px; border-radius: var(--dsw-radius-sm, 6px); }
.dshss-page-row:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); }
.dshss-page-open { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; padding: 8px; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: inherit; text-align: left; cursor: pointer; font: inherit; }
.dshss-page-open:hover { background: transparent; }
.dshss-page-open:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-page-actions { display: flex; align-items: center; gap: 2px; flex: 0 0 auto; padding-right: 4px; }
.dshss-history-remove { width: 26px; height: 26px; opacity: 0; margin-right: 2px; }
.dshss-history-row:hover .dshss-history-remove, .dshss-history-remove:focus-visible { opacity: 1; }
.dshss-page-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 40px 16px; text-align: center; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 1.6; flex: 1 1 auto; min-height: 0; }
.dshss-confirm-bar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-top: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2)); font-size: 12px; color: var(--dsw-alias-label-secondary); flex: 0 0 auto; }
.dshss-confirm-bar-text { flex: 1 1 auto; min-width: 0; }
.dshss-btn { height: 26px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.3)); border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
.dshss-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); }
.dshss-btn-primary { background: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); border-color: transparent; color: #fff; }
.dshss-btn-danger { color: var(--dsw-alias-state-error-primary); }
.dshss-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-start { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; background: var(--dsw-alias-bg-base, transparent); }
.dshss-start-inner { display: flex; flex-direction: column; gap: 22px; box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 26px 18px 32px; }
.dshss-start-search { display: flex; align-items: center; gap: 8px; height: 40px; box-sizing: border-box; padding: 0 10px 0 12px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.25)); border-radius: 10px; }
.dshss-start-search:focus-within { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-start-search input { flex: 1 1 auto; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }
.dshss-start-search input::placeholder { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-start-section { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dshss-start-heading { margin: 0 0 2px 2px; font-size: 12px; font-weight: 600; letter-spacing: 0.01em; color: var(--dsw-alias-label-secondary); }
.dshss-start-cards { display: flex; flex-direction: column; gap: 6px; }
.dshss-start-card { display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 10px; border-radius: 10px; }
.dshss-start-card:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.1)); }
.dshss-start-cardIcon { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex: 0 0 auto; border-radius: 9px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.12)); }
.dshss-start-cardText { display: flex; flex-direction: column; gap: 1px; flex: 1 1 auto; min-width: 0; }
.dshss-start-cardTitle { font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshss-start-cardDesc { font-size: 11.5px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshss-start-open { flex: 0 0 auto; height: 26px; padding: 0 12px; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.3)); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
.dshss-start-open:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); }
.dshss-start-open:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-start-path { display: flex; align-items: center; gap: 6px; margin: 0 0 2px 42px; }
.dshss-start-path input { flex: 1 1 auto; min-width: 0; height: 28px; box-sizing: border-box; padding: 0 8px; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.25)); border-radius: 6px; outline: none; }
.dshss-start-path input:focus { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-start-hint { margin: -2px 0 2px 42px; font-size: 11.5px; line-height: 1.5; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-start-failure { color: var(--dsw-alias-state-error-primary); }
.dshss-start-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dshss-start-tile { display: flex; flex-direction: column; gap: 1px; min-width: 0; padding: 0 0 9px; overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.22)); border-radius: 10px; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.06)); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.dshss-start-tile:hover { border-color: var(--dsw-alias-border-l1, rgba(127,127,127,0.35)); background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.1)); }
.dshss-start-tile:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-start-shot { position: relative; display: flex; align-items: center; justify-content: center; aspect-ratio: 16 / 10; margin-bottom: 8px; overflow: hidden; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.1)); }
.dshss-start-thumb { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top; }
.dshss-start-favBox { display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.16)); border-radius: 14px; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); }
.dshss-start-favicon { width: 36px; height: 36px; object-fit: contain; border-radius: 8px; }
.dshss-start-favLetter { font-size: 22px; font-weight: 600; line-height: 1; color: var(--dsw-alias-label-secondary); }
.dshss-start-favBox { display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.16)); border-radius: 14px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); }
.dshss-start-favicon { width: 36px; height: 36px; object-fit: contain; border-radius: 8px; }
.dshss-start-favLetter { font-size: 22px; font-weight: 600; line-height: 1; color: var(--dsw-alias-label-secondary); }
.dshss-start-favBox { display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.16)); border-radius: 14px; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); }
.dshss-start-favicon { width: 36px; height: 36px; object-fit: contain; border-radius: 8px; }
.dshss-start-favLetter { font-size: 22px; font-weight: 600; line-height: 1; color: var(--dsw-alias-label-secondary); }
.dshss-start-tileTitle { padding: 0 10px; font-size: 12.5px; font-weight: 500; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshss-start-tileUrl { padding: 0 10px; font-size: 11px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshss-start-empty { padding: 18px 10px; font-size: 12px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
/* ---- new-tab page: one to three doors per row, then recent pages ---- */
.dshss-guide-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(172px, 1fr)); gap: 8px; }
.dshss-guide-card { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 10px; border: 0.5px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.22)); border-radius: 10px; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.06)); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.dshss-guide-card:hover { border-color: var(--dsw-alias-border-l1, rgba(127,127,127,0.35)); background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.1)); }
.dshss-guide-card:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-guide-cardIcon { display: flex; align-items: center; justify-content: center; width: 30px; height: 30px; flex: 0 0 auto; border-radius: 8px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.12)); }
.dshss-guide-cardText { display: flex; flex-direction: column; gap: 1px; flex: 1 1 auto; min-width: 0; }
.dshss-guide-cardTitle { font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshss-guide-cardDesc { font-size: 11.5px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshss-guide-hint { margin: -14px 2px -6px; font-size: 11.5px; line-height: 1.5; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-guide-failure { color: var(--dsw-alias-state-error-primary); }
/* ---- rendered Markdown document with heading outline ---- */
.dshss-md-host { min-width: 0; font-family: var(--dsw-font, system-ui, -apple-system, "Segoe UI", sans-serif); color: var(--dsw-alias-label-primary); }
.dshss-md-shell { display: flex; align-items: flex-start; gap: 18px; min-width: 0; padding: 14px 16px 56px; font-size: 13.5px; line-height: 1.72; }
.dshss-md-rail { position: sticky; top: 0; flex: 0 0 auto; width: 206px; max-height: calc(100vh - 96px); overflow-y: auto; overscroll-behavior: contain; padding: 2px 8px 8px 0; border-right: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.2)); }
.dshss-md-railHead { display: flex; align-items: center; gap: 4px; margin-bottom: 4px; }
.dshss-md-railToggle { display: flex; align-items: center; gap: 6px; flex: 1 1 auto; min-width: 0; padding: 3px 6px; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; font-weight: 600; text-align: left; cursor: pointer; }
.dshss-md-railToggle:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); color: var(--dsw-alias-label-primary); }
.dshss-md-railToggle:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-md-railCount { flex: 0 0 auto; font-size: 11px; font-weight: 400; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-md-railList { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; }
.dshss-md-railRoot { margin-top: 2px; }
.dshss-md-railItem { min-width: 0; }
.dshss-md-railLink { display: block; width: 100%; box-sizing: border-box; padding: 3px 6px; border: 0; border-radius: var(--dsw-radius-sm, 4px); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 1.45; text-align: left; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshss-md-railLink:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); color: var(--dsw-alias-label-primary); }
.dshss-md-railLink:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); outline-offset: -2px; }
.dshss-md-railLink-active { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); font-weight: 600; }
.dshss-md-railEmpty { margin: 6px 6px 2px; font-size: 11.5px; line-height: 1.4; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-md-shell-closed .dshss-md-rail { width: auto; position: static; border-right: 0; padding-right: 0; }
.dshss-md-shell-closed .dshss-md-railToggle { flex: 0 0 auto; }
.dshss-md-shell-narrow { flex-direction: column; align-items: stretch; gap: 10px; padding: 12px 12px 48px; }
.dshss-md-shell-narrow .dshss-md-rail { position: static; width: 100%; max-height: 32vh; padding: 0 0 6px; border-right: 0; border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.2)); }
.dshss-md-body { flex: 1 1 auto; min-width: 0; max-width: 900px; overflow-wrap: anywhere; }
.dshss-md-body > *:first-child { margin-top: 0; }
.dshss-md-body h1, .dshss-md-body h2, .dshss-md-body h3, .dshss-md-body h4, .dshss-md-body h5, .dshss-md-body h6 { margin: 1.5em 0 0.55em; font-weight: 600; line-height: 1.32; scroll-margin-top: 6px; }
.dshss-md-body h1 { font-size: 1.62em; padding-bottom: 0.28em; border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.2)); }
.dshss-md-body h2 { font-size: 1.34em; padding-bottom: 0.2em; border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.14)); }
.dshss-md-body h3 { font-size: 1.14em; }
.dshss-md-body h4 { font-size: 1.02em; }
.dshss-md-body h5, .dshss-md-body h6 { font-size: 0.94em; color: var(--dsw-alias-label-secondary); }
.dshss-md-heading-active { color: var(--dsw-alias-label-primary); }
.dshss-md-body p { margin: 0.7em 0; }
.dshss-md-body a { color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); text-decoration: none; }
.dshss-md-body a:hover { text-decoration: underline; }
.dshss-md-body ul, .dshss-md-body ol { margin: 0.7em 0; padding-left: 1.55em; }
.dshss-md-body li { margin: 0.22em 0; }
.dshss-md-body li > p { margin: 0.2em 0; }
.dshss-md-body blockquote { margin: 0.85em 0; padding: 0.15em 0 0.15em 13px; border-left: 3px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.3)); color: var(--dsw-alias-label-secondary); }
.dshss-md-body blockquote > *:first-child { margin-top: 0; }
.dshss-md-body blockquote > *:last-child { margin-bottom: 0; }
.dshss-md-body hr { margin: 1.6em 0; border: 0; border-top: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.2)); }
.dshss-md-body img { max-width: 100%; height: auto; border-radius: var(--dsw-radius-sm, 6px); }
.dshss-md-imgLink { font-size: 12px; }
.dshss-md-ic { padding: 0.1em 0.36em; border-radius: 4px; background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.12)); font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 0.9em; }
.dshss-md-code { margin: 0.9em 0; border: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.2)); border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.08)); overflow: hidden; }
.dshss-md-codeBar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 3px 6px 3px 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.2)); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.06)); }
.dshss-md-lang { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dshss-md-copy { padding: 2px 7px; border: 0; border-radius: var(--dsw-radius-sm, 4px); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer; }
.dshss-md-copy:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)); color: var(--dsw-alias-label-primary); }
.dshss-md-pre { margin: 0; padding: 10px 12px; overflow-x: auto; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12.3px; line-height: 1.55; tab-size: 2; }
.dshss-md-pre code { font-family: inherit; }
.dshss-md-body-wrap .dshss-md-pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.dshss-md-body:not(.dshss-md-body-wrap) .dshss-md-pre { white-space: pre; }
.dshss-md-tableWrap { margin: 0.9em 0; overflow-x: auto; }
.dshss-md-body table { border-collapse: collapse; font-size: 12.5px; }
.dshss-md-body th, .dshss-md-body td { padding: 5px 10px; border: 0.5px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.25)); }
.dshss-md-body th { background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08)); font-weight: 600; }
.dshss-md-task { display: flex; align-items: flex-start; gap: 8px; }
.dshss-md-box { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; margin-top: 0.34em; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.4)); border-radius: 3px; font-size: 10px; line-height: 1; color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-md-box-on { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.dshss-md-frontmatter { margin: 0 0 1em; padding: 7px 10px; border: 0.5px dashed var(--dsw-alias-border-l2, rgba(127,127,127,0.3)); border-radius: var(--dsw-radius-sm, 6px); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.06)); overflow-x: auto; }
.dshss-md-frontmatter pre { margin: 0; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11.5px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
`;
