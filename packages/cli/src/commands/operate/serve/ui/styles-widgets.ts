/** Charts, indicator categories, decision forms, and the cycle rings. */
export const widgetStyles = `.chart { display: block; width: 100%; height: auto; max-height: 180px; color: var(--led); }
.chart .series { stroke: var(--link); stroke-width: 2; vector-effect: non-scaling-stroke; }
.chart .best { stroke: var(--muted); vector-effect: non-scaling-stroke; }
.chart.bars { height: 140px; max-height: none; } .chart.bars .bar { fill: color-mix(in srgb, var(--led) 65%, transparent); } .chart.bars .bar:hover { fill: var(--led); } .chart.bars .marked { fill: var(--bad); pointer-events: none; }
.marker { fill: var(--link); stroke: var(--link); } .marker.dip { fill: var(--warn); stroke: var(--warn); } .marker.near, .marker.breach { fill: var(--bad); stroke: var(--bad); }
figure { margin: 0; } figcaption { display: flex; justify-content: space-between; gap: var(--space-2); color: var(--muted); font-size: var(--text-xs); }
.chart-panel, section > figure { padding: var(--space-4); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
details summary { cursor: pointer; color: var(--link); }
.category-index ul { display: flex; flex-wrap: wrap; gap: var(--space-2); list-style: none; margin: 0; padding: 0; }
.category-index a { display: flex; align-items: center; gap: var(--space-2); padding: 6px var(--space-3); border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--surface); color: var(--text); text-decoration: none; }
.category-index a:hover { border-color: var(--led); } .category-count { color: var(--muted); font: var(--text-xs) var(--mono); }
.category-counts { display: inline-flex; flex-wrap: wrap; gap: var(--space-1); }
details.category { border-top: 1px solid var(--line); }
details.category > summary { display: flex; flex-wrap: wrap; align-items: center; gap: 6px var(--space-3); padding: var(--space-4) 0; color: var(--text); list-style: none; }
details.category > summary::-webkit-details-marker { display: none; }
details.category > summary::before { content: ''; width: 8px; height: 8px; border: solid var(--led); border-width: 0 2px 2px 0; transform: rotate(-45deg); transition: transform 0.15s; }
details.category[open] > summary::before { transform: rotate(45deg); }
details.category > summary h2 { margin: 0; } details.category > .cards { margin-bottom: var(--space-5); }
.decision fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.decision .fields { display: grid; gap: var(--space-1); }
.ring text { fill: var(--text); font: 11px var(--mono); } .ring circle { fill: var(--surface); stroke: var(--accent); stroke-width: 2; } .ring path { stroke: var(--line-strong); fill: none; }`;
