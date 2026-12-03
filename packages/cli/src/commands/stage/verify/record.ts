import {
  askedEvent,
  decisionId,
  judgmentEvents,
  releaseDecision,
  releaseTopic,
  runtimeResultEvents,
  tradeoffDecision,
  tradeoffEvent,
  tradeoffTopic,
  verdictDecision,
  verdictTopic,
  type Decision,
  type EventDraft,
  type ReleaseCheck,
  type Topic,
  type TradeoffOutcome,
  type VerifyOutcome,
} from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import type { EventRecorder } from '../../../runtime/history/events.ts';
import { recordMeasurement } from '../../../runtime/history/measurements.ts';
import { statusContext, type Change } from './gather.ts';

/** The head's measurement and runtime results, answers, findings, verdict, trade-off, and any ask. */
export function recordJudgment(
  ctx: CommandContext,
  forge: ForgeView,
  change: Change,
  { verdict, findings, tradeoff, release }: VerifyOutcome,
): void {
  const repo = slugOf(forge.repo);
  const pull = change.pull.number;
  const subject = { kind: 'pull' as const, number: pull };
  const measured = { repo, subject, version: change.head };
  recordMeasurement(ctx.events, measured, change.inputs.quality);
  const runtime = change.runtimeResults ? runtimeResultEvents(measured, change.runtimeResults) : [];
  const scope = { repo, pull, head: change.head, status: statusContext, origin: change.origin };
  const ask = release ? releaseAsk(pull, change.head, release) : askOf(pull, change.head, tradeoff);
  const asked = verdict === 'needs-decision' ? askedOnce(ctx.events, repo, ask) : [];
  const judged = [
    ...judgmentEvents(scope, verdict, findings),
    ...(tradeoff ? [tradeoffEvent(scope, tradeoff)] : []),
    ...(release ? [verifiedEvent(measured, release)] : []),
  ];
  const answers = [...change.decisionEvents, ...mirrored(change.decisionEvents, ask.decision)];
  [...runtime, ...answers, ...judged, ...asked].forEach(ctx.events.record);
}

interface Ask {
  decision: Decision;
  topic: Topic;
  question: string;
  where: string;
}

const verdictQuestion =
  'The verdict needs a decision: accept the findings with `/tolva accept [fingerprint]`, or reject the head with `/tolva reject`.';

/** The trade-off decision when the trade-off is neutral and unsettled, else the verdict's. */
function askOf(pull: number, head: string, tradeoff: TradeoffOutcome | undefined): Ask {
  const where = `pull/${pull}`;
  if (!tradeoff?.decision)
    return {
      decision: verdictDecision(pull, head, undefined),
      topic: verdictTopic,
      question: verdictQuestion,
      where,
    };
  const count = tradeoff.decision.findings.length;
  const question = `The trade-off is neutral (net ${tradeoff.net}) and no offsetting rule settles ${count} finding(s): accept them with \`/tolva accept [fingerprint]\`, or reject the head with \`/tolva reject\`.`;
  return { decision: tradeoffDecision(pull, head), topic: tradeoffTopic, question, where };
}

/** A release candidate always asks the `release` decision: the owner approves its version. */
function releaseAsk(pull: number, head: string, release: ReleaseCheck): Ask {
  const question = `Release ${release.version}: approve it with \`/tolva accept\`, or reject this head with \`/tolva reject\`.`;
  return {
    decision: releaseDecision(pull, head),
    topic: releaseTopic,
    question,
    where: `pull/${pull}`,
  };
}

/** The verdict's resolution, again for the trade-off or release decision its answers settle. */
function mirrored(events: readonly EventDraft[], decision: Decision): EventDraft[] {
  if (decision.topic === verdictTopic.id) return [];
  const id = decisionId(decision);
  return events.flatMap((event) =>
    event.kind === 'decision/resolved'
      ? [{ ...event, payload: { ...event.payload, id, topic: decision.topic } }]
      : [],
  );
}

function verifiedEvent(
  at: Pick<EventDraft, 'repo' | 'subject' | 'version'>,
  release: ReleaseCheck,
): EventDraft {
  const { version, since, pack } = release;
  return { ...at, kind: 'release/verified', payload: { version, ...(since && { since }), pack } };
}

/** `decision/asked` for this head, unless the log already has it. */
function askedOnce(events: EventRecorder, repo: string, ask: Ask): EventDraft[] {
  const id = decisionId(ask.decision);
  const earlier = events
    .query({ repo, kind: 'decision/asked', subject: ask.where })
    .some(
      (event) =>
        event.kind === 'decision/asked' &&
        event.version === ask.decision.version &&
        event.payload.id === id,
    );
  if (earlier) return [];
  return [askedEvent(repo, ask.decision, ask.topic, { question: ask.question, where: ask.where })];
}
