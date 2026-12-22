import type { TradeoffView } from '../../../quality/tradeoff/index.ts';
import { chartSvg } from '../charts.ts';
import { noLinks, subjectLink, type ForgeLinks } from './forge-links.ts';
import { html, raw, type Html } from './html.ts';
import { badge, section, table } from './parts.ts';
import type { Read } from './read.ts';

export type { TradeoffView };

/** The size the net chart is drawn at; it scales to the page's width. */
const netChart = { width: 480, height: 80 };

/**
 * Aspects and trade-offs over the recorded commits: the net and its trend, each aspect's score,
 * which aspects paid for which, and the last merges' nets. Without `quality:tradeoff` in this
 * build, `fallback` (the aspects `repo:status` reports) stands in.
 */
export function tradeoffSection(
  read: Read<TradeoffView>,
  fallback: Html,
  repo: string,
  links = noLinks,
): Html {
  if (!read.ok) return fallback;
  const t = read.result;
  if (t.commits === 0)
    return section(
      'Aspects and trade-offs',
      html`<p class="empty">No recorded history to score.</p>`,
    );
  return section('Aspects and trade-offs', [
    html`<p>
      Net <strong>${signed(t.net)}</strong> ${badge(t.class)} over the last ${t.commits} recorded
      commits${t.trend ? html`, trend ${badge(t.trend.heading)}` : ''}.
    </p>`,
    t.points.length > 1
      ? html`<figure>${raw(chartSvg(netSeries(t), netChart.width, netChart.height))}</figure>`
      : html``,
    aspectTable(t),
    t.payers.length === 0
      ? html``
      : html`<h3>Who paid for whom</h3>
          <ul>
            ${t.payers.map(payer)}
          </ul>`,
    mergeTable(t, repo, links),
  ]);
}

function netSeries(t: TradeoffView) {
  const points = t.points.map((point) => ({
    at: point.recordedAt,
    value: point.net,
    status: null,
  }));
  const best = Math.max(...points.map((point) => point.value));
  return { indicator: 'net', points, latest: t.net, best, drawdown: best - t.net };
}

function aspectTable(t: TradeoffView): Html {
  return table({
    caption: 'Aspect scores',
    head: ['Aspect', 'Weight', 'Score', 'Trend'],
    rows: t.aspects.map((a) => [
      a.aspect,
      a.weight,
      signed(a.score),
      badge(a.trend?.heading ?? 'flat'),
    ]),
    none: 'No aspect has a score yet.',
  });
}

function payer(p: TradeoffView['payers'][number]): Html {
  return html`<li>
    ${p.gainer} ${signed(p.gain)} paid by ${p.payer} ${signed(p.cost)} (${p.opposite} opposite
    moves)
  </li>`;
}

function mergeTable(t: TradeoffView, repo: string, links: ForgeLinks): Html {
  if (t.merges.length === 0) return html``;
  return html`<h3>Last merges</h3>
    ${table({
      caption: 'Last merges',
      head: ['Merge', 'Net', 'Class', 'Per aspect', 'Merged'],
      rows: t.merges.map((m) => [
        subjectLink(links, repo, { kind: 'pull', number: m.pull }, `#${m.pull}`),
        signed(m.net),
        badge(m.class),
        Object.entries(m.aspects)
          .map(([a, s]) => `${a} ${signed(s)}`)
          .join(', ') || '-',
        m.mergedAt.slice(0, 10),
      ]),
      none: '',
    })}`;
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}
