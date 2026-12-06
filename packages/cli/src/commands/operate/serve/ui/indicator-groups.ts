import type { IndicatorSeries } from '../../indicators/series.ts';
import { html, raw, type Html } from './html.ts';
import { seriesCard } from './indicator-card.ts';
import { byCategory, type CategoryGroup } from './indicator-categories.ts';

/**
 * The series under their categories: an index with each category's counts, then one collapsible
 * section per category, open when any of its indicators is breached, near, dipping, or worsening.
 */
export function categorizedCards(series: IndicatorSeries[]): Html {
  const groups = byCategory(series);
  return html`<nav class="category-index" aria-label="Indicator categories">
      <ul>
        ${groups.map(
          (group) =>
            html`<li>
              <a href="#category-${group.category.id}"
                ><span class="category-name">${group.category.label}</span
                ><span class="category-count">${group.series.length}</span>${counts(group)}</a
              >
            </li>`,
        )}
      </ul>
    </nav>
    ${groups.map(categorySection)}`;
}

function categorySection(group: CategoryGroup): Html {
  const { category, series } = group;
  const open = group.breaches + group.warnings + group.worse > 0;
  return html`<details class="category" id="category-${category.id}" ${open ? raw(' open') : ''}>
    <summary>
      <h2>${category.label}</h2>
      <span class="muted"
        >${series.length} ${series.length === 1 ? 'indicator' : 'indicators'}</span
      >
      ${counts(group)}
    </summary>
    <div class="cards">${series.map(seriesCard)}</div>
  </details>`;
}

/** The breach count always, the near or dipping and worsening counts when there are any. */
function counts({ breaches, warnings, worse }: CategoryGroup): Html {
  const count = (n: number, word: string, tone: string) =>
    html`<span class="badge ${n ? tone : 'quiet'}">${n} ${word}</span>`;
  return html`<span class="category-counts"
    >${count(breaches, breaches === 1 ? 'breach' : 'breaches', 'bad')}${
      warnings ? count(warnings, 'near', 'warn') : ''
    }${worse ? count(worse, 'worse', 'bad') : ''}</span
  >`;
}
