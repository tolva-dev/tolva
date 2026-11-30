import { pageScript } from './page-script.ts';

/** The web UI: one page that reads the same envelopes the CLI prints. */
export const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>tolva</title>
<link rel="icon" href="data:,">
<style>
:root { --bg: #fafaf9; --fg: #1c1917; --muted: #78716c; --line: #e7e5e4; --ok: #15803d; --bad: #b91c1c; --wait: #a16207; }
@media (prefers-color-scheme: dark) { :root { --bg: #1c1917; --fg: #f5f5f4; --muted: #a8a29e; --line: #44403c; --ok: #4ade80; --bad: #f87171; --wait: #facc15; } }
body { margin: 0; padding: 24px 16px; background: var(--bg); color: var(--fg); font: 14px/1.5 system-ui, sans-serif; }
main { max-width: 960px; margin: 0 auto; }
h1 { font-size: 20px; margin: 0 0 16px; } h2 { font-size: 15px; margin: 24px 0 8px; }
input { font: inherit; padding: 4px 8px; border: 1px solid var(--line); background: transparent; color: inherit; border-radius: 4px; }
.table { overflow-x: auto; } table { width: 100%; border-collapse: collapse; }
td, th { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); white-space: nowrap; }
th { color: var(--muted); font-weight: 500; }
.c0 { color: var(--ok); } .c1, .c2 { color: var(--bad); } .c3 { color: var(--wait); } .muted { color: var(--muted); }
h3 { font-size: 14px; margin: 16px 0 4px; text-transform: capitalize; }
.chart { display: block; } .chart .series { stroke: var(--fg); stroke-width: 1.5; } .chart .best { stroke: var(--muted); }
.claims { white-space: normal; } .claim-pass { color: var(--ok); } .claim-fail, .claim-error { color: var(--bad); } .claim-none { color: var(--muted); }
.marker { fill: var(--fg); stroke: var(--fg); } .marker.dip { fill: var(--wait); stroke: var(--wait); } .marker.near, .marker.breach { fill: var(--bad); stroke: var(--bad); }
</style>
</head>
<body>
<main>
<h1>tolva</h1>
<label>Repository <input id="repo" placeholder="owner/name"></label>
<h2>Pull requests</h2>
<div class="table"><table><thead><tr><th>Pull request</th><th>Last command</th><th>Outcome</th><th>At</th></tr></thead><tbody id="pulls"></tbody></table></div>
<h2>Rates, last 90 days</h2>
<div class="table"><table><thead><tr><th>Repository</th><th>Origin</th><th>Rule</th><th>Opened</th><th>Merged</th><th>Closed</th><th>Reverted</th><th>Merge</th><th>Revert</th><th>Override</th><th>Accept</th></tr></thead><tbody id="rates"></tbody></table></div>
<h2>Recent runs</h2>
<div class="table"><table><thead><tr><th>At</th><th>Target</th><th>Command</th><th>Outcome</th></tr></thead><tbody id="runs"></tbody></table></div>
<h2>Indicators on the default branch</h2>
<p class="muted">Dashed line: high-water mark. Markers: circle ok, square dip, triangle near, cross breach; the last value is always marked.</p>
<div class="table"><table><thead><tr><th>Repository</th><th>Indicator</th><th>Chart</th><th>Latest</th><th>Best</th><th>Drawdown</th><th>Trend</th></tr></thead><tbody id="indicators"></tbody></table></div>
<h2>Features by status</h2>
<p class="muted">Claims: \u2713 passes, \u2717 fails, ! could not run, \u00b7 not recorded; the newest result on the default branch.</p>
<p class="muted" id="features-source"></p>
<div class="table" id="features"></div>
</main>
<script>
${pageScript}
</script>
</body>
</html>
`;
