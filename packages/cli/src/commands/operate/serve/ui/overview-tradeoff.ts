import { chartSvg } from '../charts.ts';
import { href, html, link, raw, type Html } from './html.ts';
import { badge, section, table } from './parts.ts';
import type { Read } from './read.ts';

/** The fields of `quality:tradeoff`'s result the panel shows. */
export interface TradeoffView {
  net: number;
  class: string;
  commits: number;
  trend: { heading: string } | null;
  points: { recordedAt: string; net: number }[];
  aspects: { aspect: string; weight: string; score: number; trend?: { heading: string } | null }[];
  payers: { gainer: string; gain: number; payer: string; cost: number; opposite: number }[];
  merges: {
    pull: number;
    net: number;
    class: string;
    aspects: Record<string, number>;
    mergedAt: string;
  }[];
}

/**
 * Aspects and trade-offs over the recorded commits: the net and its trend, each aspect's score,
 * which aspects paid for which, and the last merges' nets. Without `quality:tradeoff` in this
 * build, `fallback` (the aspects `repo:status` reports) stands in.
 */
export function tradeoffSection(read: Read<TradeoffView>, fallback: Html, repo: string): Html {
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
    t.points.length > 1 ? html`<figure>${raw(chartSvg(netSeries(t), 480, 80))}</figure>` : html``,
    aspectTable(t),
    t.payers.length === 0
      ? html``
      : html`<h3>Who paid for whom</h3>
          <ul>
            ${t.payers.map(payer)}
          </ul>`,
    mergeTable(t, repo),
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

function mergeTable(t: TradeoffView, repo: string): Html {
  if (t.merges.length === 0) return html``;
  return html`<h3>Last merges</h3>
    ${table({
      caption: 'Last merges',
      head: ['Merge', 'Net', 'Class', 'Per aspect', 'Merged'],
      rows: t.merges.map((m) => [
        link(href('/pull', { repo, number: m.pull }), `#${m.pull}`),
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
