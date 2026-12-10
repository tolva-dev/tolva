import type { RunEvent } from '@tolva/core';
import type { DecisionsView } from '../../decisions/index.ts';
import type { LogView } from '../../log/index.ts';
import { decisionCard } from './decision-card.ts';
import { commitLink, openOnForge, unlinked, type RepoLinks } from './forge-links.ts';
import { html, type Html } from './html.ts';
import { notice, section } from './parts.ts';
import { commandsSection, recipeSection, runtimeSection } from './pull-evidence.ts';
import { findingsSection, verdictSection } from './pull-findings.ts';
import { findingsOn, latestHead, newestOn, ofKind, runtimeOn, verdictsOn } from './pull-model.ts';
import { tradeoffSection } from './pull-tradeoff.ts';
import { readCommand } from './read.ts';
import type { PageRequest, View } from './view.ts';
import { subjectUsageSection } from './view-usage.ts';

/** One pull request: verdict, findings by effect, trade-off, recipe and runtime evidence, usage. */
export const pullView: View = {
  path: '/pull',
  label: 'Pull request',
  scope: 'repository',
  async render(request) {
    const number = Number(request.query.get('number'));
    const { repo } = request;
    if (!repo || !Number.isInteger(number) || number < 1)
      return {
        title: 'Pull request',
        body: notice('Name a repository and a pull request number.'),
      };
    return {
      title: `${repo}#${number}`,
      body: await pullBody(request, repo, number),
      refresh: 60,
      repoAction: '/',
    };
  },
};

async function pullBody({ ctx, forge }: PageRequest, repo: string, number: number): Promise<Html> {
  const log = ['operate:log', '--repo', repo, '--pr', String(number), '--limit', '2000'];
  const [events, decisions, links] = await Promise.all([
    readCommand<LogView>(ctx, log),
    readCommand<DecisionsView>(ctx, ['operate:decisions', '--repo', repo]),
    forge,
  ]);
  if (!events.ok) return notice(`Could not read the run log: ${events.error}`);
  const open = decisions.ok ? decisions.result.decisions.filter((d) => d.number === number) : [];
  const cards = open.map((d, i) => decisionCard(d, i, links));
  const page = openOnForge(links, repo, { kind: 'pull', number });
  return html`${page.html ? html`<p>${page}</p>` : ''}${pullSections(events.result.events, cards, { repo, links })}`;
}

/** The sections of a pull request page from its events, newest first. */
export function pullSections(events: RunEvent[], decisions: Html[] = [], at = unlinked): Html {
  const head = latestHead(events);
  return html`<p class="muted">Head ${headLink(at, head)} · ${events.length} events recorded</p>
    ${decisions.length > 0 ? section('Waiting for you', html`<div class="cards">${decisions}</div>`) : ''}
    ${verdictSection(verdictsOn(events, head), head, at)}
    ${findingsSection(
      findingsOn(events, head).map((event) => event.payload.finding),
      { ...at, head },
    )}
    ${tradeoffSection(newestOn(events, 'tradeoff/result', head))}
    ${recipeSection(newestOn(events, 'recipe/result', head), { ...at, head })}
    ${runtimeSection(runtimeOn(events, head))} ${subjectUsageSection(events)}
    ${commandsSection(ofKind(events, 'command/run'))}`;
}

function headLink({ repo, links }: RepoLinks, head: string | undefined): Html {
  return head ? commitLink(links, repo, head) : html`<code>-</code>`;
}
