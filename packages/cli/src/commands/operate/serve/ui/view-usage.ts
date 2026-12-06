import type { RunEvent } from '@tolva/core';
import { usageSummary } from '@tolva/core';
import type { UsageView } from '../../usage/index.ts';
import { usd } from '../../usage/format.ts';
import { href, html, link, type Html } from './html.ts';
import { notice, section } from './parts.ts';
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
  async render({ ctx, repo, query }) {
    const range = ranges.includes(query.get('range') ?? '') ? (query.get('range') ?? '') : '30';
    const since = new Date(Date.now() - Number(range) * 86_400_000).toISOString().slice(0, 10);
    const read = await readCommand<UsageView>(ctx, [
      'operate:usage',
      '--since',
      since,
      ...repoFlag(repo),
    ]);
    return {
      title: 'Usage',
      body: html`${rangeLinks(repo, range)}${usageBody(read)}`,
      refresh: 300,
    };
  },
};

function rangeLinks(repo: string | undefined, range: string): Html {
  const item = (days: string) =>
    days === range
      ? html`<strong>${days} days</strong>`
      : link(href('/usage', { repo, range: days }), `${days} days`);
  return html`<p class="muted">
    ${ranges.map((days, index) => html`${index > 0 ? ' · ' : ''}${item(days)}`)}
  </p>`;
}

export function usageBody(read: Read<UsageView>): Html {
  if (!read.ok) return notice(`Could not read usage: ${read.error}`);
  const { billing, groups, rateLimits } = read.result;
  const priced = billing.metered.calls > 0;
  const table = (caption: string, rows: UsageView['groups']['repo']) =>
    usageTable(caption, rows, 10, priced);
  return html`${totalsSections(read.result)}
  ${priced ? section('Cost per day', costTrend(groups.day)) : html``} ${windowsSection(rateLimits)}
  ${section('Top consumers', [
    table('Repository', groups.repo),
    table('Stage', groups.stage),
    table('Recipe', groups.recipe),
    table('Subject', groups.subject),
    table('Model', groups.model),
  ])}`;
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
