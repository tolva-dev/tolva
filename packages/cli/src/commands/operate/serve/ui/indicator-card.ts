import type { IndicatorSeries } from '../../indicators/series.ts';
import { chartSvg } from '../charts.ts';
import { commitLink, noLinks, type ForgeLinks } from './forge-links.ts';
import { html, raw, time, type Html } from './html.ts';
import { badge, stats, table } from './parts.ts';

/** The size a series card draws its chart at; it scales to the card's width. */
const cardChart = { width: 320, height: 96 };

/** One series: its chart with the range and span as text, its numbers, and every point. */
export function seriesCard(series: IndicatorSeries, links: ForgeLinks = noLinks): Html {
  const values = series.points.map((point) => point.value);
  return html`<article class="card">
    <h3><code>${series.indicator}</code></h3>
    <p class="muted">
      ${series.repo} · ${series.direction === 'up' ? 'higher is better' : 'lower is better'}
    </p>
    ${stats([
      ['Latest', rounded(series.latest)],
      ['Best', rounded(series.best)],
      ['Drawdown', rounded(series.drawdown)],
      ['Trend', badge(series.trend?.heading ?? 'flat')],
    ])}
    <figure>
      ${raw(chartSvg(series, cardChart.width, cardChart.height))}
      <figcaption>
        <span>${series.points[0]?.at.slice(0, 10) ?? ''}</span
        ><span>${values.length ? `${Math.min(...values)} to ${Math.max(...values)}` : ''}</span
        ><span>${series.points.at(-1)?.at.slice(0, 10) ?? ''}</span>
      </figcaption>
    </figure>
    <details>
      <summary>${series.points.length} values</summary>
      ${pointsTable(series, links)}
    </details>
  </article>`;
}

function pointsTable(series: IndicatorSeries, links: ForgeLinks): Html {
  return table({
    caption: `${series.indicator} values`,
    head: ['At', 'Commit', 'Value', 'Status'],
    rows: [...series.points]
      .reverse()
      .map((point) => [
        time(point.at),
        point.commit ? commitLink(links, series.repo, point.commit) : html`<code>-</code>`,
        String(point.value),
        point.status ? badge(point.status) : html`<span class="muted">not judged</span>`,
      ]),
    none: 'No values.',
  });
}

function rounded(value: number): number {
  return Math.round(value * 1000) / 1000;
}
