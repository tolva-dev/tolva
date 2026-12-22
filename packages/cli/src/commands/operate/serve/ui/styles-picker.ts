/**
 * The repository selector at the top of the sidebar's Repository group: a field showing the chosen
 * repository that opens, in place, a list of each owner's repositories with their open work.
 */
export const pickerStyles = `.picker { position: relative; }
.picker > summary { display: flex; flex-direction: column; justify-content: center; min-height: 44px; padding: var(--space-1) 34px var(--space-1) var(--space-3); border: 1px solid var(--line-strong); border-radius: var(--radius-sm); background: var(--ground); color: var(--text); list-style: none; cursor: pointer; }
.picker > summary::-webkit-details-marker { display: none; }
.picker > summary::after { content: ''; position: absolute; right: 14px; top: 22px; width: 7px; height: 7px; margin-top: -5px; border: solid var(--led); border-width: 0 2px 2px 0; transform: rotate(45deg); }
.picker > summary:hover, .picker[open] > summary { border-color: var(--led); }
.picker-current { font: 500 var(--text-sm)/1.4 var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.picker-panel { margin-top: var(--space-2); max-height: min(60vh, 520px); overflow: auto; padding: var(--space-2); border: 1px solid var(--line-strong); border-radius: var(--radius-sm); background: var(--ground); }
.picker-panel .repo { display: flex; gap: var(--space-1); margin-bottom: var(--space-2); } .picker-panel .repo input { flex: 1; min-width: 0; } .picker-panel .repo button { padding: 6px var(--space-3); }
.picker-list, .picker-list ul { list-style: none; margin: 0; padding: 0; }
.picker-owner { display: flex; justify-content: space-between; margin: var(--space-2) var(--space-2) var(--space-1); padding-top: var(--space-2); border-top: 1px solid var(--line); color: var(--muted); font: 600 var(--text-xs) var(--heading); letter-spacing: 0.06em; text-transform: uppercase; }
.picker-choice { display: block; padding: 6px var(--space-2); border-radius: var(--radius-sm); color: var(--text); text-decoration: none; }
.picker-choice:hover, .picker-choice:focus-visible { background: var(--raised); outline-offset: -2px; }
.picker-choice[aria-current='true'] { box-shadow: inset 2px 0 0 var(--led); background: color-mix(in srgb, var(--led) 8%, transparent); }
.picker-name { display: block; font-weight: 600; font-size: 14px; overflow-wrap: anywhere; }
.picker-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 2px var(--space-2); font-size: var(--text-xs); }
.picker-waiting { color: var(--warn); font-weight: 600; } .picker-last { color: var(--muted); } .picker-last code { font-size: var(--text-xs); }
.picker-none { margin: var(--space-2); }`;
