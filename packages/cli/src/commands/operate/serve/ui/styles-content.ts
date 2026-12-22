/**
 * The content blocks: sections with a weighted head and one vertical rhythm, tables in one style
 * (raised head row, rules between rows, numbers right-aligned in tabular figures), stat tiles,
 * cards, badges, and designed empty and error states.
 */
export const contentStyles = `.page-body { display: flex; flex-direction: column; gap: var(--space-4); }
.page-body > section { margin-top: var(--space-6); } .page-body > section:first-child { margin-top: 0; }
section, .stack { display: flex; flex-direction: column; gap: var(--space-4); min-width: 0; }
.section-head { display: flex; flex-direction: column; gap: var(--space-1); padding-bottom: var(--space-2); border-bottom: 1px solid var(--line); }
.section-head p { color: var(--muted); font-size: var(--text-sm); max-width: 80ch; }
section > h3, .stack > h3 { margin-top: var(--space-2); font-size: var(--text-base); }
.muted { color: var(--muted); } .small { font-size: var(--text-sm); }
.empty { padding: var(--space-4) var(--space-5); border: 1px dashed var(--line-strong); border-radius: var(--radius); color: var(--muted); }
.notice { padding: var(--space-3) var(--space-4); border: 1px solid color-mix(in srgb, var(--warn) 35%, var(--line)); border-left: 3px solid var(--warn); border-radius: var(--radius-sm); background: color-mix(in srgb, var(--warn) 6%, var(--surface)); }
.table { overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); }
table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 14px; }
caption.title { caption-side: top; text-align: left; padding: var(--space-3) var(--cell-x); font: 600 var(--text-base)/var(--leading-tight) var(--heading); border-bottom: 1px solid var(--line); }
th, td { text-align: left; padding: var(--cell-y) var(--cell-x); border-bottom: 1px solid var(--line); vertical-align: top; }
th { padding-block: var(--space-2); background: var(--raised); color: var(--muted); font-weight: 600; font-size: var(--text-xs); letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }
tbody tr:last-child td { border-bottom: 0; }
tbody tr:hover td { background: color-mix(in srgb, var(--raised) 55%, transparent); }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.tables { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr)); gap: var(--space-4); align-items: start; }
.stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: var(--space-3); margin: 0; }
.stats div { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; padding: var(--space-3) var(--space-4); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
.stats dt { color: var(--muted); font-size: var(--text-xs); font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
.stats dd { margin: 0; font: 600 22px/1.2 var(--heading); overflow-wrap: anywhere; } .stats dd code { font-size: var(--text-base); }
.stats dd time { white-space: normal; }
.stats dd .badge { font-family: var(--body); font-size: var(--text-sm); vertical-align: middle; }
.badge { display: inline-block; padding: 0 var(--space-2); border-radius: 999px; border: 1px solid color-mix(in srgb, currentColor 45%, transparent); background: color-mix(in srgb, currentColor 10%, transparent); font-size: var(--text-xs); font-weight: 600; line-height: 20px; white-space: nowrap; }
.badge.good { color: var(--good); } .badge.warn { color: var(--warn); } .badge.bad { color: var(--bad); } .badge.quiet { color: var(--muted); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: var(--space-4); }
.cards.settings { align-items: start; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); }
dl.fields-of.settings-list { grid-template-columns: minmax(0, 1fr); }
dl.fields-of.settings-list > dt { padding-bottom: 0; } dl.fields-of.settings-list > dd { padding-top: 2px; border-top: 0; }
dl.settings-list > dt code { color: var(--muted); font-size: var(--text-xs); }
section > form { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-1); }
.chips code { padding: 1px 6px; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--raised); overflow-wrap: anywhere; }
.card { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; padding: var(--space-4) var(--space-5); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
.card h3 { overflow-wrap: anywhere; } .card h3 code { font-size: var(--text-base); }
.card > p.muted { font-size: var(--text-sm); margin-top: calc(-1 * var(--space-2)); }
.card .stats { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-5); }
.card .stats div { padding: 0; border: 0; background: none; } .card .stats dd { font-size: var(--text-md); }
.filters { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: end; padding: var(--space-4); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
.filters div { display: flex; flex-direction: column; gap: var(--space-1); }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.segmented { display: inline-flex; border: 1px solid var(--line-strong); border-radius: var(--radius-sm); overflow: hidden; font-size: var(--text-sm); }
.segmented a, .segmented strong { padding: 6px var(--space-4); text-decoration: none; color: var(--muted); }
.segmented > * + * { border-left: 1px solid var(--line-strong); }
.segmented strong { color: var(--text); background: color-mix(in srgb, var(--led) 14%, transparent); }
.segmented a:hover { color: var(--text); background: var(--raised); }
dl.fields-of { display: grid; grid-template-columns: minmax(110px, max-content) minmax(0, 1fr); gap: 0 var(--space-4); margin: 0; }
dl.fields-of > dt, dl.fields-of > dd { padding: 6px 0; border-top: 1px solid var(--line); }
dl.fields-of > dt:first-of-type, dl.fields-of > dt:first-of-type + dd { border-top: 0; }
dl.fields-of > dt { color: var(--muted); font-size: var(--text-sm); } dl.fields-of > dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
dl.fields-of dl.fields-of { padding-left: var(--space-3); border-left: 2px solid var(--line); }
.secret { color: var(--muted); font-family: var(--mono); font-size: var(--text-sm); letter-spacing: 0.1em; }
meter { width: 64px; height: 10px; vertical-align: middle; }
@media (max-width: 720px) {
  :root { --cell-y: 7px; --cell-x: 10px; } h1 { font-size: 22px; }
  .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .stats dd { font-size: 19px; }
  .card { padding: var(--space-4); }
}`;
