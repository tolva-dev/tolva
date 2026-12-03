import type { IndicatorSeries } from '../../indicators/series.ts';
import { chartSvg } from '../charts.ts';
import { html, raw, short, time, type Html } from './html.ts';
import { badge, empty, notice, stats, table } from './parts.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import type { View } from './view.ts';

export interface IndicatorsResult {
  series: IndicatorSeries[];
}

/** The size a series card draws its chart at; it scales to the card's width. */
const cardChart = { width: 320, height: 96 };

/** The ranges the filter offers, in days; `all` reads everything recorded. */
const ranges = ['30', '90', '365', 'all'];

/** Each indicator of the default branch charted over its history, with its points as a table. */
export const indicatorsView: View = {
  path: '/indicators',
  label: 'Indicators',
  async render({ ctx, repo, query }) {
    const range = ranges.includes(query.get('range') ?? '') ? (query.get('range') as string) : '90';
    const since = sinceFor(range, new Date());
    const argv = ['operate:indicators', ...repoFlag(repo), ...(since ? ['--since', since] : [])];
    const read = await readCommand<IndicatorsResult>(ctx, argv);
    return {
      title: 'Indicators',
      body: html`${rangeForm(repo, range)}${indicatorsBody(read)}`,
      refresh: 300,
    };
  },
};

export function sinceFor(range: string, now: Date): string | undefined {
  if (range === 'all') return undefined;
  return new Date(now.getTime() - Number(range) * 86_400_000).toISOString().slice(0, 10);
}

function rangeForm(repo: string | undefined, range: string): Html {
  const option = (value: string) =>
    html`<option value="${value}" ${value === range ? raw(' selected') : ''}>
      ${value === 'all' ? 'Everything' : `Last ${value} days`}
    </option>`;
  return html`<form class="filters" method="get" action="/indicators">
      ${repo ? html`<input type="hidden" name="repo" value="${repo}" />` : ''}
      <div>
        <label for="range">Range</label
        ><select id="range" name="range">
          ${ranges.map(option)}
        </select>
      </div>
      <button type="submit">Apply</button>
    </form>
    <p class="muted">
      Dashed line: high-water mark. Markers: circle ok, square dip, triangle near, cross breach; the
      last value is always marked.
    </p>`;
}

export function indicatorsBody(
  read: Read<IndicatorsResult>,
  filter: (series: IndicatorSeries) => boolean = () => true,
): Html {
  if (!read.ok) return notice(`Could not read the indicators: ${read.error}`);
  const series = read.result.series.filter(filter);
  return series.length === 0
    ? empty('No indicator values recorded in this range.')
    : html`<div class="cards">${series.map(seriesCard)}</div>`;
}

/** One series: its chart with the range and span as text, its numbers, and every point. */
function seriesCard(series: IndicatorSeries): Html {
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
      ${pointsTable(series)}
    </details>
  </article>`;
}

function pointsTable(series: IndicatorSeries): Html {
  return table({
    caption: `${series.indicator} values`,
    head: ['At', 'Commit', 'Value', 'Status'],
    rows: [...series.points]
      .reverse()
      .map((point) => [
        time(point.at),
        html`<code>${short(point.commit)}</code>`,
        String(point.value),
        point.status ? badge(point.status) : html`<span class="muted">not judged</span>`,
      ]),
    none: 'No values.',
  });
}

function rounded(value: number): number {
  return Math.round(value * 1000) / 1000;
}
