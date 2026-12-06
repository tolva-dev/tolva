import type { StatusView } from '../../../repo/status/index.ts';
import type { DecisionsView } from '../../decisions/index.ts';
import type { LogView } from '../../log/index.ts';
import { html } from './html.ts';
import { aspectsSection, hotspotsSection, statusSection } from './overview-status.ts';
import { tradeoffSection, type TradeoffView } from './overview-tradeoff.ts';
import { openWorkSection, repositoriesSection } from './overview-work.ts';
import { readCommand, readInClone, repoFlag, type Reader } from './read.ts';
import type { View } from './view.ts';

/** Every repository at a glance, or one repository: status, aspects, hotspots, and open work. */
export const overviewView: View = {
  path: '/',
  label: 'Overview',
  async render({ ctx, repo, forge }) {
    const [decisions, log, links] = await Promise.all([
      readCommand<DecisionsView>(ctx, ['operate:decisions', ...repoFlag(repo)]),
      readEvents(ctx, repo),
      forge,
    ]);
    const open = decisions.ok ? decisions.result.decisions : [];
    if (!repo) return { title: 'Overview', body: repositoriesSection(log, open), refresh: 60 };
    const [status, tradeoff] = await Promise.all([
      readInClone<StatusView>(ctx, repo, ['repo:status']),
      readInClone<TradeoffView>(ctx, repo, ['quality:tradeoff']),
    ]);
    const at = { repo, links };
    const body = html`${statusSection(status, at)} ${openWorkSection(repo, open, log, links)}
    ${tradeoffSection(tradeoff, aspectsSection(status), repo, links)} ${hotspotsSection(status, at)}`;
    return { title: repo, body, refresh: 60 };
  },
};

async function readEvents(ctx: Reader, repo: string | undefined) {
  const read = (kind: string) =>
    readCommand<LogView>(ctx, [
      'operate:log',
      '--kind',
      kind,
      '--limit',
      '1000',
      ...repoFlag(repo),
    ]);
  const reads = await Promise.all([read('command/run'), read('verdict')]);
  return reads.flatMap((each) => (each.ok ? each.result.events : []));
}
