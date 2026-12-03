import type { DecisionsView } from '../../decisions/index.ts';
import { decisionCard } from './decision-card.ts';
import { html, type Html } from './html.ts';
import { empty, notice } from './parts.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import type { View } from './view.ts';

/** The decisions waiting for the owner, each answerable from its card. */
export const decisionsView: View = {
  path: '/decisions',
  label: 'Decisions',
  async render({ ctx, repo, actions }) {
    const read = await readCommand<DecisionsView>(ctx, ['operate:decisions', ...repoFlag(repo)]);
    return {
      title: 'Decisions waiting for you',
      body: decisionsBody(read, { actions }),
      refresh: 300,
    };
  },
};

/** Whether answers can be posted from the page. */
export interface Answering {
  actions: boolean;
}

export function decisionsBody(read: Read<DecisionsView>, answering: Answering): Html {
  if (!read.ok) return notice(`Could not read the decisions: ${read.error}`);
  const { decisions } = read.result;
  return html`${actionsNote(answering)}
  ${decisions.length === 0 ? empty('Nothing is waiting for you.') : html`<div class="cards">${decisions.map(decisionCard)}</div>`}`;
}

function actionsNote({ actions }: Answering): Html {
  return actions
    ? html`<p class="muted">
        An answer posts the same <code>/tolva</code> comment <code>tolva decide</code> posts, with
        your own credential, after you confirm it.
      </p>`
    : notice('Answers are off on this host; answer with tolva decide.');
}
