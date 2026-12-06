import type { RunEvent } from '@tolva/core';
import { usageSummary } from '@tolva/core';
import type { UsageView } from '../../usage/index.ts';
import { usd } from '../../usage/render.ts';
import { noLinks } from './forge-links.ts';
import { href, html, link, type Html } from './html.ts';
import { notice, section } from './parts.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import { costTrend, totalsStats, usageTable } from './usage-parts.ts';
import type { View } from './view.ts';

/** The windows the page offers, in days. */
const ranges = ['30', '90'];

/** What model calls cost: totals, the trend per day, the top consumers, and per improvement. */
export const usageView: View = {
  path: '/usage',
  label: 'Usage',
  async render({ ctx, repo, query, forge }) {
    const range = ranges.includes(query.get('range') ?? '') ? (query.get('range') ?? '') : '30';
    const since = new Date(Date.now() - Number(range) * 86_400_000).toISOString().slice(0, 10);
    const [read, links] = await Promise.all([
      readCommand<UsageView>(ctx, ['operate:usage', '--since', since, ...repoFlag(repo)]),
      forge,
    ]);
    return {
      title: 'Usage',
      body: html`${rangeLinks(repo, range)}${usageBody(read, links)}`,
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

export function usageBody(read: Read<UsageView>, links = noLinks): Html {
  if (!read.ok) return notice(`Could not read usage: ${read.error}`);
  const { totals, groups, improvements } = read.result;
  const perMerged = improvements.perMerged === null ? '-' : usd(improvements.perMerged);
  return html`${section('Totals', totalsStats(totals, [['Per merged improvement', perMerged]]))}
  ${section('Cost per day', costTrend(groups.day))}
  ${section('Top consumers', [
    usageTable('Repository', groups.repo),
    usageTable('Stage', groups.stage),
    usageTable('Recipe', groups.recipe),
    usageTable('Subject', groups.subject, 10, links),
    usageTable('Model', groups.model),
  ])}`;
}

/** The model usage recorded on one subject, from its own events, for its page. */
export function subjectUsageSection(events: readonly RunEvent[]): Html {
  const { totals, groups } = usageSummary(events, '');
  if (totals.calls === 0) return html``;
  return section('Model usage', [totalsStats(totals), usageTable('Stage', groups.stage)]);
}
