import type { IndicatorSeries } from '../../indicators/series.ts';
import { html, raw, type Html } from './html.ts';
import { seriesCard } from './indicator-card.ts';
import { categorizedCards } from './indicator-groups.ts';
import { empty, notice } from './parts.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import type { View } from './view.ts';

export interface IndicatorsResult {
  series: IndicatorSeries[];
}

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
      body: html`${rangeForm(repo, range)}${indicatorsBody(read, () => true, categorizedCards)}`,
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
  cards: (series: IndicatorSeries[]) => Html = plainCards,
): Html {
  if (!read.ok) return notice(`Could not read the indicators: ${read.error}`);
  const series = read.result.series.filter(filter);
  return series.length === 0 ? empty('No indicator values recorded in this range.') : cards(series);
}

function plainCards(series: IndicatorSeries[]): Html {
  return html`<div class="cards">${series.map(seriesCard)}</div>`;
}
