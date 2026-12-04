import type { Agent, RunProcess } from '@tolva/agents';
import { repositorySubject, type Effect, type IsTestFile, type Module } from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { git } from '../../../runtime/git/git.ts';
import { recipeResultOn } from '../../../runtime/recipes/evidence/collect.ts';
import type { Writer } from '../../../runtime/writer/writer.ts';
import type { FixOutcome } from './agent-fix.ts';
import { declinedEvents } from './declined.ts';
import { fixCandidate } from './fix-candidate.ts';
import { proposeFix } from './propose.ts';
import type { Candidate } from './select.ts';

export interface Applied {
  outcome: 'opened' | 'held' | 'stale' | Exclude<FixOutcome, { ok: true }>['outcome'];
  detail: string;
  url?: string;
  files?: string[];
  effects?: Effect[];
}

export interface ApplyContext {
  ctx: CommandContext;
  modules: Module[];
  forge: ForgeView;
  writer: Writer;
  base: string;
  agent: Agent | undefined;
  isTest: IsTestFile;
  /** Runs the commands that re-measure a CI artifact; the real process runner when omitted. */
  run?: RunProcess | undefined;
}

/**
 * Fixes the candidate and proposes the fix; the recipe's evidence of a fix that opened no pull
 * request is recorded on the repository, at the commit the fix started from, and so is a declined
 * or blocked agent, whose signals then cool down.
 */
export async function applyCandidate(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
): Promise<Applied> {
  const start = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const fixed = await fixCandidate(path, candidate, context);
  const applied = await proposeFix(path, candidate, context, fixed);
  const repo = slugOf(context.forge.repo);
  if (applied.outcome !== 'opened' && fixed.evidence) {
    const at = { subject: repositorySubject, version: start };
    context.ctx.events.record(recipeResultOn(repo, at, fixed.evidence));
  }
  declinedEvents(repo, start, candidate, fixed).forEach((event) =>
    context.ctx.events.record(event),
  );
  return applied;
}
