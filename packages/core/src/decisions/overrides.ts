import type { Answer, Decision, Resolution, Topic } from './decisions.ts';
import type { Override } from '../judgment/verdicts.ts';

/** Overrides of a pull request's verdict: accept findings, or reject the head. */
export const verdictTopic: Topic = {
  id: 'verdict',
  options: [
    { verb: 'accept', argument: 'optional' },
    { verb: 'reject', stops: true },
  ],
  answeredBy: 'writers',
  default: { verb: 'wait' },
};

/** The verdict decision for one head, answerable after the head was pushed. */
export function verdictDecision(
  pull: number,
  head: string,
  pushedAt: string | undefined,
): Decision {
  return {
    topic: verdictTopic.id,
    subject: { kind: 'pull', number: pull },
    version: head,
    ...(pushedAt && { since: pushedAt }),
  };
}

/** The overrides `judge` applies for the head the resolution answered. */
export function overridesOf(resolution: Resolution, head: string): Override[] {
  return resolution.state === 'answered'
    ? resolution.answers.map((answer) => overrideOf(answer, head))
    : [];
}

function overrideOf({ verb, argument, reason, by, at }: Answer, head: string): Override {
  const action = verb === 'reject' ? 'reject' : 'accept';
  return {
    head,
    action,
    ...(argument && { fingerprint: argument }),
    by,
    at,
    ...(reason && { reason }),
  };
}
