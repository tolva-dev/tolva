/**
 * The shell: a left sidebar on the card ground, its sections grouped by scope with the current one
 * lit by an LED line, beside the content column. A checkbox toggles it without script: it collapses
 * the sidebar on a wide screen and opens it as a drawer over the page at phone width.
 */
export const shellStyles = `.skip { position: absolute; left: -999px; } .skip:focus { left: var(--space-4); top: var(--space-2); z-index: 9; background: var(--surface); padding: var(--space-1) var(--space-2); }
.shell { display: grid; grid-template-columns: var(--sidebar) minmax(0, 1fr); min-height: 100vh; background: linear-gradient(to right, var(--surface) calc(var(--sidebar) - 1px), var(--line) 0 var(--sidebar), transparent 0); }
.sidebar nav { display: flex; flex-direction: column; gap: var(--space-5); }
.sidebar { position: sticky; top: 0; height: 100vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-5); padding: var(--space-4) var(--space-3); background: var(--surface); border-right: 1px solid var(--line); }
.brand { display: flex; align-items: center; gap: var(--space-2); padding: 0 var(--space-2); color: var(--text); text-decoration: none; }
.brand svg { width: 28px; height: 28px; flex: none; } .wordmark { font-size: 22px; font-weight: 700; }
.mark-line { stroke: var(--mark); } .mark-dot { fill: var(--dot); }
.nav-group { display: flex; flex-direction: column; gap: var(--space-2); }
.nav-title { padding: 0 var(--space-2); color: var(--muted); font: 600 var(--text-xs)/1.2 var(--heading); letter-spacing: 0.08em; text-transform: uppercase; }
.nav-group ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.nav-group a { display: flex; align-items: center; min-height: 32px; padding: 2px var(--space-3); border-radius: var(--radius-sm); color: var(--muted); text-decoration: none; font-weight: 500; font-size: 14px; }
.nav-group a:hover { color: var(--text); background: var(--raised); }
.nav-group a[aria-current='page'] { color: var(--text); background: color-mix(in srgb, var(--led) 11%, transparent); box-shadow: inset 2px 0 0 var(--led); }
.side-foot { margin-top: auto; display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4) var(--space-2) 0; border-top: 1px solid var(--line); }
.side-foot .theme { width: 100%; }
.token { display: flex; flex-direction: column; gap: var(--space-1); } .token input { width: 100%; }
.content { display: flex; flex-direction: column; min-width: 0; }
.bar { position: sticky; top: 0; z-index: 4; display: flex; align-items: center; gap: var(--space-3); min-height: 52px; padding: 0 var(--space-5); background: color-mix(in srgb, var(--ground) 88%, transparent); backdrop-filter: blur(6px); border-bottom: 1px solid var(--line); }
.bar .brand { display: none; padding: 0; } .bar .brand svg { width: 24px; height: 24px; } .bar .wordmark { font-size: 19px; }
.crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); min-width: 0; color: var(--muted); font-size: var(--text-sm); }
.crumbs span + span::before { content: '/'; margin-right: var(--space-2); color: var(--line-strong); }
.crumbs .here { color: var(--text); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nav-toggle { position: absolute; opacity: 0; width: 1px; height: 1px; }
.nav-button { display: inline-flex; flex-direction: column; justify-content: center; gap: 4px; width: 36px; height: 36px; padding: 0 9px; border: 1px solid var(--line-strong); border-radius: var(--radius-sm); cursor: pointer; }
.nav-button span { display: block; height: 2px; border-radius: 1px; background: var(--text); }
.nav-button:hover { border-color: var(--led); }
.nav-toggle:focus-visible ~ .shell .bar .nav-button { outline: 2px solid var(--focus); outline-offset: 2px; }
.scrim { display: none; }
main { width: 100%; max-width: var(--content); margin: 0 auto; padding: var(--space-6) var(--space-6) var(--space-7); display: flex; flex-direction: column; gap: var(--space-7); }
.content > footer { width: 100%; max-width: var(--content); margin: auto auto 0; padding: var(--space-4) var(--space-6) var(--space-5); color: var(--muted); font-size: var(--text-sm); border-top: 1px solid var(--line); }
.page-head { display: flex; flex-direction: column; gap: var(--space-2); }
.page-head .kicker { color: var(--led); font: 600 var(--text-xs)/1.2 var(--heading); letter-spacing: 0.08em; text-transform: uppercase; }
.page-head .lede { color: var(--muted); max-width: 72ch; }
@media (min-width: 961px) {
  .nav-toggle:checked ~ .shell { grid-template-columns: 0 minmax(0, 1fr); background: none; }
  .nav-toggle:checked ~ .shell .sidebar { visibility: hidden; padding: 0; border: 0; }
  .nav-toggle:checked ~ .shell .bar .brand { display: flex; }
}
@media (max-width: 960px) {
  .shell { grid-template-columns: minmax(0, 1fr); background: none; }
  .sidebar { position: fixed; z-index: 8; left: 0; top: 0; width: min(300px, 86vw); transform: translateX(-100%); transition: transform 0.2s ease; box-shadow: var(--shadow); visibility: hidden; }
  .nav-toggle:checked ~ .shell .sidebar { transform: none; visibility: visible; }
  .nav-toggle:checked ~ .shell .scrim { display: block; position: fixed; inset: 0; z-index: 7; background: rgb(3 6 12 / 0.55); }
  .bar { padding: 0 var(--space-4); } .bar .brand { display: flex; }
  .crumbs span:not(.here) { display: none; } .crumbs span + span::before { content: none; }
  main { padding: var(--space-5) var(--space-4) var(--space-6); gap: var(--space-6); }
  .content > footer { padding: var(--space-4); }
}
@media (prefers-reduced-motion: reduce) { .sidebar { transition: none; } }`;
