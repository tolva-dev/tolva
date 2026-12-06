import { headerStyles } from './styles-header.ts';

/**
 * The page's stylesheet, from the brand tokens (docs/assets/brand/README.md): night, card, and pipe
 * grounds with sodium and ice on dark, the default; paper, ink, and amber-700 on light. Oxanium
 * heads and Inter body when installed; nothing is loaded from elsewhere.
 */
export const styles = `:root {
  --ground: #070b14; --surface: #0d1526; --line: #18233a; --line-strong: #2a3a5a;
  --text: #e6eef7; --muted: #8c9bb4; --accent: #ffb547; --on-accent: #03060c; --link: #a8e6ff;
  --focus: #a8e6ff; --good: #7ee2a8; --warn: #ffb547; --bad: #ff8f8f; --mark: #ffb547; --dot: #a8e6ff; --led: #a8e6ff;
  --heading: 'Oxanium', 'Inter', system-ui, sans-serif; --body: 'Inter', system-ui, sans-serif;
  --mono: 'JetBrains Mono', ui-monospace, monospace; color-scheme: dark;
}
:root[data-theme='light'] {
  --ground: #f7f7f5; --surface: #ffffff; --line: #d9dce1; --line-strong: #b8bec8;
  --text: #0b1220; --muted: #4f5b6d; --accent: #b45309; --on-accent: #f7f7f5; --link: #9a4507;
  --focus: #b45309; --good: #15803d; --warn: #9a4507; --bad: #b91c1c; --mark: #0b1220; --dot: #ffb547; --led: #b45309;
  color-scheme: light;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--ground); color: var(--text); font: 15px/1.55 var(--body); }
a { color: var(--link); text-underline-offset: 2px; }
a.forge { color: var(--muted); text-decoration: none; font-size: 0.85em; padding: 0 2px; } a.forge:hover { color: var(--link); }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
h1, h2, h3, .wordmark { font-family: var(--heading); font-weight: 600; letter-spacing: -0.01em; }
h1 { font-size: 26px; margin: 8px 0 16px; } h2 { font-size: 19px; margin: 32px 0 10px; } h3 { font-size: 16px; margin: 20px 0 6px; }
code, pre, .mono { font-family: var(--mono); font-size: 13px; }
pre { white-space: pre-wrap; word-break: break-word; background: var(--ground); border: 1px solid var(--line); padding: 8px; border-radius: 6px; max-height: 360px; overflow: auto; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.skip { position: absolute; left: -999px; } .skip:focus { left: 16px; top: 8px; z-index: 2; background: var(--surface); padding: 4px 8px; }
main { max-width: 1120px; margin: 0 auto; padding: 16px 16px 48px; }
footer { max-width: 1120px; margin: 0 auto; padding: 16px; color: var(--muted); font-size: 13px; border-top: 1px solid var(--line); }
label { font-weight: 500; }
input, select, textarea { font: inherit; color: var(--text); background: var(--ground); border: 1px solid var(--line-strong); border-radius: 6px; padding: 6px 8px; min-height: 36px; max-width: 100%; }
button { font: inherit; font-weight: 600; min-height: 36px; padding: 6px 14px; border-radius: 6px; border: 1px solid var(--line-strong); background: transparent; color: var(--text); cursor: pointer; }
button.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
button:disabled { cursor: not-allowed; opacity: 0.55; }
.filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin: 0 0 16px; }
.filters div { display: flex; flex-direction: column; gap: 4px; }
.muted { color: var(--muted); } .empty { color: var(--muted); font-style: italic; }
.notice { border-left: 3px solid var(--warn); padding: 6px 12px; background: var(--surface); }
.table { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
tbody tr:last-child td { border-bottom: 0; }
th { color: var(--muted); font-weight: 500; font-size: 13px; white-space: nowrap; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
.badge { display: inline-block; padding: 0 8px; border-radius: 999px; border: 1px solid currentColor; font-size: 12.5px; font-weight: 600; white-space: nowrap; }
.badge.good { color: var(--good); } .badge.warn { color: var(--warn); } .badge.bad { color: var(--bad); } .badge.quiet { color: var(--muted); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 14px; min-width: 0; }
.card h3 { margin-top: 0; overflow-wrap: anywhere; }
.stats { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0 0 8px; }
.stats div { min-width: 90px; } .stats dt { color: var(--muted); font-size: 13px; } .stats dd { margin: 0; font-family: var(--heading); font-size: 20px; font-weight: 600; }
meter { width: 64px; height: 10px; vertical-align: middle; }
.chart { display: block; width: 100%; height: auto; max-height: 180px; }
.chart .series { stroke: var(--link); stroke-width: 2; vector-effect: non-scaling-stroke; }
.chart .best { stroke: var(--muted); vector-effect: non-scaling-stroke; }
.marker { fill: var(--link); stroke: var(--link); } .marker.dip { fill: var(--warn); stroke: var(--warn); } .marker.near, .marker.breach { fill: var(--bad); stroke: var(--bad); }
figure { margin: 0; } figcaption { display: flex; justify-content: space-between; gap: 8px; color: var(--muted); font-size: 12.5px; }
dl.fields-of { display: grid; grid-template-columns: minmax(90px, max-content) 1fr; gap: 4px 16px; margin: 0; } dl.fields-of dt { color: var(--muted); } dl.fields-of dd { margin: 0; min-width: 0; }
time { white-space: nowrap; }
details summary { cursor: pointer; color: var(--link); }
.category-index ul { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; margin: 0 0 8px; padding: 0; }
.category-index a { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 6px; background: var(--surface); color: var(--text); text-decoration: none; }
.category-index a:hover { border-color: var(--line-strong); } .category-count { color: var(--muted); font: 12.5px var(--mono); }
.category-counts { display: inline-flex; flex-wrap: wrap; gap: 4px; }
details.category { border-top: 1px solid var(--line); margin-top: 12px; }
details.category > summary { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 14px 0; color: var(--text); list-style: none; }
details.category > summary::-webkit-details-marker { display: none; }
details.category > summary::before { content: ''; width: 8px; height: 8px; border: solid var(--led); border-width: 0 2px 2px 0; transform: rotate(-45deg); transition: transform 0.15s; }
details.category[open] > summary::before { transform: rotate(45deg); }
details.category > summary h2 { margin: 0; } details.category > .cards { margin-bottom: 20px; }
.decision fieldset { border: 0; padding: 0; margin: 8px 0 0; display: flex; flex-wrap: wrap; gap: 6px; }
.decision .fields { display: grid; gap: 4px; margin-top: 8px; }
.ring text { fill: var(--text); font: 11px var(--mono); } .ring circle { fill: var(--surface); stroke: var(--accent); stroke-width: 2; } .ring path { stroke: var(--line-strong); fill: none; }
${headerStyles}
@media (max-width: 720px) {
  h1 { font-size: 22px; } th, td { padding: 6px 8px; }
}`;
