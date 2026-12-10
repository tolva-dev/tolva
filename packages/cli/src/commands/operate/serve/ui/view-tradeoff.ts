import type { StatusView } from '../../../repo/status/index.ts';
import { aspectsSection } from './overview-status.ts';
import { tradeoffSection, type TradeoffView } from './overview-tradeoff.ts';
import { notice } from './parts.ts';
import { readInClone } from './read.ts';
import type { View } from './view.ts';

/** The repository's aspects over its recorded commits: the net, each aspect's score, and who paid for whom. */
export const tradeoffView: View = {
  path: '/tradeoff',
  label: 'Trade-off',
  async render({ ctx, repo, forge }) {
    const lede =
      'How the quality aspects moved over the recorded commits of the default branch, and which gains were paid for by another aspect.';
    if (!repo)
      return {
        title: 'Trade-off',
        lede,
        body: notice('Choose a repository to see its trade-offs.'),
      };
    const [status, tradeoff, links] = await Promise.all([
      readInClone<StatusView>(ctx, repo, ['repo:status']),
      readInClone<TradeoffView>(ctx, repo, ['quality:tradeoff']),
      forge,
    ]);
    return {
      title: 'Trade-off',
      lede,
      body: tradeoffSection(tradeoff, aspectsSection(status), repo, links),
      refresh: 300,
    };
  },
};
