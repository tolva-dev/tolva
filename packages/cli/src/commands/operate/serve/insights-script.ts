import { chartScript } from './charts.ts';
import { tradeoffScript } from './tradeoff-script.ts';

/**
 * The page's indicator charts and features table. It uses `cell` and `row` from the page script
 * and the chart functions, whose source it declares first.
 */
export const insightsScript = `${chartScript}
const statuses = ['proposed', 'goal', 'invariant', 'retired'];
const query = (repo) => new URLSearchParams(repo ? { repo } : {});
const chartCell = (s) => { const td = document.createElement('td'); td.innerHTML = chartSvg(s); return td; };
const indicatorCells = (s) => [cell(s.repo), cell(s.indicator), chartCell(s), cell(String(s.latest)), cell(String(s.best)), cell(String(s.drawdown)), cell(s.trend?.heading ?? '-')];
async function loadIndicators(repo) {
  const envelope = await (await fetch('/api/operate:indicators?' + query(repo))).json();
  document.getElementById('indicators').replaceChildren(...(envelope.result?.series ?? []).map((s) => row(indicatorCells(s))));
}
const claimsText = (f) => f.passing === null ? f.claims.length + ' (results not recorded)' : f.passing + ' of ' + f.claims.length + ' passing';
const claimMarks = { pass: '\u2713', fail: '\u2717', error: '!' };
function claimLine(claim) {
  const line = document.createElement('div');
  const mark = document.createElement('span');
  mark.className = 'claim-' + (claim.result ?? 'none');
  mark.textContent = claimMarks[claim.result] ?? '\u00b7';
  mark.title = claim.result ?? 'not recorded';
  line.append(mark, ' ' + claim.text);
  return line;
}
function claimsCell(f) {
  const td = cell(claimsText(f), 'claims');
  td.append(...f.claims.map(claimLine));
  return td;
}
const featureCells = (f) => [cell(f.id), cell(f.title), claimsCell(f), cell(String(f.evidence)), cell(f.issues.join('; ') || '-')];
function featureGroup(status, features) {
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  heading.textContent = status + ' (' + features.length + ')';
  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>Feature</th><th>Title</th><th>Claims</th><th>Tests</th><th>Issues</th></tr></thead>';
  const body = document.createElement('tbody');
  body.append(...features.map((f) => row(featureCells(f))));
  table.append(body);
  section.append(heading, table);
  return section;
}
async function loadFeatures(repo) {
  const envelope = await (await fetch('/api/operate:features?' + query(repo))).json();
  const groups = envelope.result?.statuses ?? {};
  const shown = statuses.filter((status) => (groups[status] ?? []).length > 0);
  const where = envelope.result?.ref ? envelope.result.repo + ' at ' + envelope.result.ref : 'No checkout to read features from.';
  document.getElementById('features-source').textContent = where;
  document.getElementById('features').replaceChildren(...shown.map((status) => featureGroup(status, groups[status])));
}
function loadInsights() {
  const repo = document.getElementById('repo').value.trim();
  loadIndicators(repo);
  loadFeatures(repo);
  loadTradeoff(repo);
}
${tradeoffScript}`;
