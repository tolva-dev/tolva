import {
  askedEvent,
  decisionId,
  judgmentEvents,
  runtimeResultEvents,
  verdictDecision,
  verdictTopic,
  type EventDraft,
  type VerifyOutcome,
} from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import type { EventRecorder } from '../../../runtime/history/events.ts';
import { recordMeasurement } from '../../../runtime/history/measurements.ts';
import { statusContext, type Change } from './gather.ts';

/** The head's measurement and runtime results, answers, findings, verdict, and any ask. */
export function recordJudgment(
  ctx: CommandContext,
  forge: ForgeView,
  change: Change,
  { verdict, findings }: VerifyOutcome,
): void {
  const repo = slugOf(forge.repo);
  const pull = change.pull.number;
  const subject = { kind: 'pull' as const, number: pull };
  const measured = { repo, subject, version: change.head };
  recordMeasurement(ctx.events, measured, change.inputs.quality);
  const runtime = change.runtimeResults ? runtimeResultEvents(measured, change.runtimeResults) : [];
  const scope = { repo, pull, head: change.head, status: statusContext, origin: change.origin };
  const asked = verdict === 'needs-decision' ? askedOnce(ctx.events, repo, pull, change.head) : [];
  const judged = judgmentEvents(scope, verdict, findings);
  [...runtime, ...change.decisionEvents, ...judged, ...asked].forEach(ctx.events.record);
}

const question =
  'The verdict needs a decision: accept the findings with `/tolva accept [fingerprint]`, or reject the head with `/tolva reject`.';

/** `decision/asked` for the verdict on this head, unless the log already has it. */
function askedOnce(events: EventRecorder, repo: string, pull: number, head: string): EventDraft[] {
  const decision = verdictDecision(pull, head, undefined);
  const id = decisionId(decision);
  const earlier = events
    .query({ repo, kind: 'decision/asked', subject: `pull/${pull}` })
    .some(
      (event) =>
        event.kind === 'decision/asked' && event.version === head && event.payload.id === id,
    );
  if (earlier) return [];
  return [askedEvent(repo, decision, verdictTopic, { question, where: `pull/${pull}` })];
}
