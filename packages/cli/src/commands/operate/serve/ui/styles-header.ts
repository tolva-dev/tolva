/**
 * The header: a square-edged strip on the card ground with a pipe rule under it. The current
 * section is lit by an LED line sitting on that rule, not a rounded chip; the repository selector
 * opens a panel listing each owner's repositories.
 */
export const headerStyles = `.top { position: relative; z-index: 3; display: flex; flex-wrap: wrap; align-items: stretch; gap: 0 20px; min-height: 56px; padding: 0 16px; border-bottom: 1px solid var(--line); background: var(--surface); }
.top > * { align-self: center; }
.brand { display: flex; align-items: center; gap: 8px; color: var(--text); text-decoration: none; }
.brand svg { width: 28px; height: 28px; } .wordmark { font-size: 22px; font-weight: 700; }
.mark-line { stroke: var(--mark); } .mark-dot { fill: var(--dot); }
.top nav { align-self: stretch; display: flex; }
nav ul { display: flex; flex-wrap: wrap; gap: 0 2px; list-style: none; margin: 0; padding: 0; }
nav li { display: flex; }
nav a { display: flex; align-items: center; padding: 0 12px; margin-bottom: -1px; border-bottom: 2px solid transparent; color: var(--muted); text-decoration: none; font-weight: 500; }
nav a:hover { color: var(--text); border-bottom-color: var(--line-strong); }
nav a[aria-current='page'] { color: var(--text); border-bottom-color: var(--led); background: linear-gradient(to top, color-mix(in srgb, var(--led) 12%, transparent), transparent 70%); }
.picker { position: relative; margin-left: auto; }
.picker > summary { display: flex; flex-direction: column; justify-content: center; min-width: 220px; min-height: 40px; padding: 2px 34px 2px 10px; border: 1px solid var(--line-strong); border-radius: 6px; background: var(--ground); color: var(--text); list-style: none; cursor: pointer; }
.picker > summary::-webkit-details-marker { display: none; }
.picker > summary::after { content: ''; position: absolute; right: 14px; top: 50%; width: 7px; height: 7px; margin-top: -6px; border: solid var(--led); border-width: 0 2px 2px 0; transform: rotate(45deg); }
.picker[open] > summary { border-color: var(--led); }
.picker-kicker { color: var(--muted); font: 600 10.5px/1.2 var(--heading); letter-spacing: 0.08em; text-transform: uppercase; }
.picker-current { font: 500 13px/1.4 var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 260px; }
.picker-panel { position: absolute; right: 0; top: calc(100% + 6px); width: min(460px, calc(100vw - 32px)); max-height: min(70vh, 560px); overflow: auto; padding: 10px; border: 1px solid var(--line-strong); border-radius: 8px; background: var(--surface); box-shadow: 0 12px 32px rgb(0 0 0 / 0.35); }
.picker-panel .repo { display: flex; gap: 6px; margin-bottom: 8px; } .picker-panel .repo input { flex: 1; }
.picker-list, .picker-list ul { list-style: none; margin: 0; padding: 0; }
.picker-owner { display: flex; justify-content: space-between; margin: 10px 8px 4px; padding-top: 8px; border-top: 1px solid var(--line); color: var(--muted); font: 600 12px var(--heading); letter-spacing: 0.06em; text-transform: uppercase; }
.picker-choice { display: block; padding: 6px 8px; border-radius: 6px; color: var(--text); text-decoration: none; }
.picker-choice:hover, .picker-choice:focus-visible { background: var(--line); outline-offset: -2px; }
.picker-choice[aria-current='true'] { box-shadow: inset 2px 0 0 var(--led); background: color-mix(in srgb, var(--led) 8%, transparent); }
.picker-name { display: block; font-weight: 600; overflow-wrap: anywhere; }
.picker-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; font-size: 12.5px; }
.picker-waiting { color: var(--warn); font-weight: 600; } .picker-last { color: var(--muted); } .picker-last code { font-size: 12px; }
.picker-none { margin: 8px; }
.token { display: flex; gap: 6px; align-items: center; }
@media (max-width: 720px) {
  .top { padding: 8px 16px 0; gap: 8px 12px; } .top nav { order: 3; width: 100%; overflow-x: auto; } nav ul { flex-wrap: nowrap; } nav a { min-height: 40px; white-space: nowrap; }
  .picker { margin-left: auto; } .picker > summary { min-width: 0; } .picker-current { max-width: 40vw; } .picker-panel { position: fixed; left: 16px; right: 16px; top: 64px; width: auto; }
}`;
