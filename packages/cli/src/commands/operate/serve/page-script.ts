import { decisionsScript } from './decisions-script.ts';
import { insightsScript } from './insights-script.ts';

/** The page's script: pull requests, rates, and runs, the indicator charts and features, decisions. */
export const pageScript = `const outcomes = ['ok', 'negative', 'error', 'waiting'];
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
${insightsScript}
${decisionsScript}
const repoValue = () => document.getElementById('repo').value.trim();
document.getElementById('repo').addEventListener('change', () => { load(); loadInsights(); loadDecisions(repoValue()); });
load();
loadInsights();
loadDecisions('');
setInterval(load, 30000);
setInterval(() => { loadInsights(); loadDecisions(repoValue()); }, 300000);`;
