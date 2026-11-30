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
</main>
<script>
const outcomes = ['ok', 'negative', 'error', 'waiting'];
const cell = (text, cls) => { const td = document.createElement('td'); td.textContent = text; if (cls) td.className = cls; return td; };
const row = (cells) => { const tr = document.createElement('tr'); tr.append(...cells); return tr; };
const target = (e) => e.subject.number === undefined ? e.repo : e.repo + '#' + e.subject.number;
const outcome = (e) => cell(outcomes[e.payload.code] ?? String(e.payload.code), 'c' + e.payload.code);
function latestPerPull(entries) {
  const seen = new Map();
  entries.filter((e) => e.subject.kind === 'pull').forEach((e) => { if (!seen.has(target(e))) seen.set(target(e), e); });
  return [...seen.values()];
}
const percent = (rate) => rate === null ? '-' : Math.round(rate * 100) + '%';
const rateCells = (r) => [r.repo, r.origin, r.rule ?? '-', r.opened, r.merged, r.closed, r.reverted].map((v) => cell(String(v))).concat([r.mergeRate, r.revertRate, r.overrideRate, r.acceptRate].map((v) => cell(percent(v))));
async function loadRates(repo) {
  const envelope = await (await fetch('/api/operate:rates?' + new URLSearchParams(repo ? { repo } : {}))).json();
  document.getElementById('rates').replaceChildren(...(envelope.result?.rows ?? []).map((r) => row(rateCells(r))));
}
async function load() {
  const repo = document.getElementById('repo').value.trim();
  loadRates(repo);
  const query = new URLSearchParams({ kind: 'command/run', limit: '500', ...(repo && { repo }) });
  const envelope = await (await fetch('/api/operate:log?' + query)).json();
  const entries = envelope.result?.events ?? [];
  document.getElementById('pulls').replaceChildren(...latestPerPull(entries).map((e) => row([cell(target(e)), cell(e.payload.command), outcome(e), cell(e.at, 'muted')])));
  document.getElementById('runs').replaceChildren(...entries.slice(0, 100).map((e) => row([cell(e.at, 'muted'), cell(target(e)), cell(e.payload.command), outcome(e)])));
}
document.getElementById('repo').addEventListener('change', load);
load();
setInterval(load, 30000);
</script>
</body>
</html>
`;
