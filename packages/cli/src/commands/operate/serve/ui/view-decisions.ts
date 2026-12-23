import type { DecisionsView } from '../../decisions/index.ts';
import { decisionCard } from './decision-card.ts';
import { noLinks } from './forge-links.ts';
import { html, type Html } from './html.ts';
import { empty, notice } from './parts.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import type { View } from './view.ts';
import { readWaitingPulls, waitingSection } from './waiting-section.ts';

/** The decisions waiting for the owner, each answerable from its card. */
export const decisionsView: View = {
  path: '/decisions',
  label: 'Decisions',
  async render({ ctx, repo, actions, forge }) {
    const [read, waiting, links] = await Promise.all([
      readCommand<DecisionsView>(ctx, ['operate:decisions', ...repoFlag(repo)]),
      readWaitingPulls(ctx, repo),
      forge,
    ]);
    return {
      title: 'Decisions waiting for you',
      body: html`${decisionsBody(read, { actions }, links)} ${waitingSection(waiting, repo, links)}`,
      refresh: 300,
    };
  },
};

/** Whether answers can be posted from the page. */
export interface Answering {
  actions: boolean;
}

export function decisionsBody(
  read: Read<DecisionsView>,
  answering: Answering,
  links = noLinks,
): Html {
  if (!read.ok) return notice(`Could not read the decisions: ${read.error}`);
  const { decisions } = read.result;
  return html`${actionsNote(answering)}
  ${decisions.length === 0 ? empty('Nothing is waiting for you.') : html`<div class="cards">${decisions.map((d, i) => decisionCard(d, i, links))}</div>`}`;
}

function actionsNote({ actions }: Answering): Html {
  return actions
    ? html`<p class="muted">
        An answer posts the same <code>/tolva</code> comment <code>tolva decide</code> posts, with
        your own credential, after you confirm it.
      </p>`
    : notice('Answers are off on this host; answer with tolva decide.');
}
