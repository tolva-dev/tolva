/**
 * The page's aspects panel: the net and its trend as a chart, the per-aspect scores, who paid for
 * whom, and the last merges' nets. It uses `cell`, `row`, `query`, and `chartSvg` declared before it.
 */
export const tradeoffScript = `const signed = (n) => n > 0 ? '+' + n : String(n);
const netSeries = (t) => { const points = t.points.map((p) => ({ at: p.recordedAt, value: p.net, status: null })); const values = points.map((p) => p.value); return { indicator: 'net', points, latest: t.net, best: Math.max(...values), drawdown: Math.max(...values) - t.net }; };
const aspectCells = (a) => [cell(a.aspect), cell(a.weight), cell(signed(a.score), a.score < 0 ? 'c1' : a.score > 0 ? 'c0' : ''), cell(a.trend?.heading ?? '-')];
const payerText = (p) => p.gainer + ' ' + signed(p.gain) + ' paid by ' + p.payer + ' ' + signed(p.cost) + ' (' + p.opposite + ' opposite moves)';
const mergeCells = (m) => [cell('#' + m.pull), cell(signed(m.net), m.net < 0 ? 'c1' : m.net > 0 ? 'c0' : ''), cell(m.class), cell(Object.entries(m.aspects).map(([a, s]) => a + ' ' + signed(s)).join(', ') || '-'), cell(m.mergedAt, 'muted')];
async function loadTradeoff(repo) {
  const t = (await (await fetch('/api/quality:tradeoff?' + query(repo))).json()).result;
  const summary = !t || t.commits === 0 ? 'No recorded history to score.' : 'Net ' + signed(t.net) + ' ' + t.class + ' over the last ' + t.commits + ' recorded commits' + (t.trend ? ', trend ' + t.trend.heading : '') + '.';
  document.getElementById('tradeoff-summary').textContent = summary;
  document.getElementById('tradeoff-chart').innerHTML = t && t.points.length > 1 ? chartSvg(netSeries(t), 480, 80) : '';
  document.getElementById('aspects').replaceChildren(...(t?.aspects ?? []).map((a) => row(aspectCells(a))));
  document.getElementById('payers').replaceChildren(...(t?.payers ?? []).map((p) => { const li = document.createElement('li'); li.textContent = payerText(p); return li; }));
  document.getElementById('merges').replaceChildren(...(t?.merges ?? []).map((m) => row(mergeCells(m))));
}
`;
