import type { RunEvent } from '@tolva/core';
import { usageSummary } from '@tolva/core';
import type { UsageView } from '../../usage/index.ts';
import { usd } from '../../usage/format.ts';
import { noLinks } from './forge-links.ts';
import { html, type Html } from './html.ts';
import { notice, section } from './parts.ts';
import { daysBefore, rangeLinks, rangeOf } from './range.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import { subscriptionStats, windowsSection } from './subscription-parts.ts';
import { costTrend, totalsStats, usageTable } from './usage-parts.ts';
import type { View } from './view.ts';

/** The windows the page offers, in days. */
const ranges = ['30', '90'];

/**
 * What model calls used: metered calls in USD with the trend per day and per improvement,
 * subscription calls in calls and tokens with the plan windows, and the top consumers.
 */
export const usageView: View = {
  path: '/usage',
  label: 'Usage',
  scope: 'overall',
  async render({ ctx, repo, query, forge }) {
    const range = rangeOf(query, ranges);
    const since = daysBefore(range);
    const [read, links] = await Promise.all([
      readCommand<UsageView>(ctx, ['operate:usage', '--since', since, ...repoFlag(repo)]),
      forge,
    ]);
    return {
      title: 'Usage',
      lede: 'What model calls cost and used: metered calls in dollars, subscription calls in calls and tokens, and who used the most.',
      body: html`<div class="toolbar">${rangeLinks('/usage', repo, ranges, range)}</div>
        ${usageBody(read, links)}`,
      refresh: 300,
    };
  },
};

export function usageBody(read: Read<UsageView>, links = noLinks): Html {
  if (!read.ok) return notice(`Could not read usage: ${read.error}`);
  const { billing, groups, rateLimits } = read.result;
  const priced = billing.metered.calls > 0;
  const table = (caption: string, rows: UsageView['groups']['repo']) =>
    usageTable(caption, rows, 10, priced, links);
  return html`${totalsSections(read.result)}
  ${
    priced
      ? section(
          'Cost per day',
          html`<figure class="chart-panel">
            ${costTrend(groups.day)}
            <figcaption>
              <span>${groups.day[0]?.key}</span><span>${groups.day.at(-1)?.key}</span>
            </figcaption>
          </figure>`,
        )
      : html``
  }
  ${windowsSection(rateLimits)}
  ${section(
    'Top consumers',
    html`<div class="tables">
        ${[
          table('Repository', groups.repo),
          table('Stage', groups.stage),
          table('Recipe', groups.recipe),
          table('Model', groups.model),
        ]}
      </div>
      ${table('Subject', groups.subject)}`,
  )}`;
}

/** One totals section while every call is billed the same way; metered and subscription apart otherwise. */
function totalsSections({ totals, billing, improvements }: UsageView): Html {
  const perMerged = improvements.perMerged === null ? '-' : usd(improvements.perMerged);
  const metered = (sums: typeof totals) =>
    totalsStats(sums, [['Per merged improvement', perMerged]]);
  if (billing.subscription.calls === 0) return section('Totals', metered(totals));
  const flat = section('Subscription', subscriptionStats(billing.subscription));
  if (billing.metered.calls === 0) return flat;
  return html`${section('Metered', metered(billing.metered))}${flat}`;
}

/** The model usage recorded on one subject, from its own events, for its page. */
export function subjectUsageSection(events: readonly RunEvent[]): Html {
  const { totals, groups, billing } = usageSummary(events, '');
  if (totals.calls === 0) return html``;
  const priced = billing.metered.calls > 0;
  const sums = priced ? totalsStats(totals) : subscriptionStats(totals);
  return section('Model usage', [sums, usageTable('Stage', groups.stage, 10, priced)]);
}
