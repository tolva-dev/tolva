import { subjectText, type EventKind, type EventPayload, type RunEvent } from '@tolva/core';

/** `<at>  <kind>  <repo> [subject]  <what happened>`. */
export function renderEvent(event: RunEvent): string {
  const target =
    event.subject.kind === 'repository'
      ? event.repo
      : `${event.repo} ${subjectText(event.subject)}`;
  return `${event.at}  ${event.kind.padEnd(18)}${target.padEnd(24)}${detailOf(event)}`;
}

const details: { [K in EventKind]: (payload: EventPayload<K>) => string } = {
  'command/run': ({ command, code }) => `${command} exited ${code}`,
  verdict: ({ status, verdict }) => `${status} ${verdict}`,
  finding: ({ finding }) => `${finding.effect} ${finding.kind} ${finding.fingerprint}`,
  'decision/answered': ({ verb, author, valid, because }) =>
    `${verb} by @${author}${valid ? '' : ` ignored: ${because ?? 'unknown'}`}`,
  'decision/resolved': ({ topic, state, chosen, by }) =>
    `${topic} ${state} ${chosen.join(',')} by ${by}`.replace(/\s+/g, ' '),
  'agent/report': ({ stage, agent, outcome, usage, task, status }) =>
    `${stage} ${agent} ${outcome}${task ? ` ${task.kind} ${status ?? ''}`.trimEnd() : ''}${usage?.costUsd === undefined ? '' : ` $${usage.costUsd.toFixed(2)}`}`,
  write: ({ kind, outcome, as, reason }) =>
    `${kind} ${outcome}${as === 'person' ? ' as person' : ''}${reason ? `: ${reason}` : ''}`,
};

function detailOf(event: RunEvent): string {
  const render = details[event.kind] as ((payload: unknown) => string) | undefined;
  return render ? render(event.payload) : '';
}
