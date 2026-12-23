import type { StatusView } from '../../../repo/status/index.ts';
import type { DecisionsView } from '../../decisions/index.ts';
import type { LogView } from '../../log/index.ts';
import { href, html, link } from './html.ts';
import { aspectsSection, hotspotsSection, statusSection } from './overview-status.ts';
import { repositoriesBody } from './overview-repos.ts';
import type { TradeoffView } from './overview-tradeoff.ts';
import { openWorkSection } from './overview-work.ts';
import { readCommand, readInClone, repoFlag, type Reader } from './read.ts';
import { readCatalog } from './repo-catalog.ts';
import { tradeoffSummary } from './tradeoff-summary.ts';
import type { View } from './view.ts';
import { readWaitingPulls, waitingSection } from './waiting-section.ts';

/** Every repository at a glance, or one repository: status, open work, trade-off, and hotspots. */
export const overviewView: View = {
  path: '/',
  label: 'Overview',
  async render({ ctx, repo, forge }) {
    const [decisions, waiting, links] = await Promise.all([
      readCommand<DecisionsView>(ctx, ['operate:decisions', ...repoFlag(repo)]),
      readWaitingPulls(ctx, repo),
      forge,
    ]);
    const open = decisions.ok ? decisions.result.decisions : [];
    if (!repo)
      return {
        title: 'Repositories',
        lede: 'Every repository tolva works on from this machine, with what is open and what waits for you.',
        body: html`${repositoriesBody(await readCatalog(ctx), open, new Date(), links)}
        ${waitingSection(waiting, repo, links)}`,
        refresh: 60,
      };
    const [status, tradeoff, log] = await Promise.all([
      readInClone<StatusView>(ctx, repo, ['repo:status']),
      readInClone<TradeoffView>(ctx, repo, ['quality:tradeoff']),
      readEvents(ctx, repo),
    ]);
    const at = { repo, links };
    const body = html`${statusSection(status, at)} ${waitingSection(waiting, repo, links)}
      ${openWorkSection(repo, open, log, links)}
      <p>${link(href('/pulls', { repo }), 'Every pull request and issue')}</p>
      ${tradeoffSummary(tradeoff, repo)} ${aspectsSection(status)} ${hotspotsSection(status, at)}`;
    return { title: repo, body, refresh: 60 };
  },
};

async function readEvents(ctx: Reader, repo: string) {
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
