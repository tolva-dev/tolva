import {
  billingModeOf,
  subjectText,
  type EventKind,
  type EventPayload,
  type RunEvent,
} from '@tolva/core';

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
  'signal/snapshot': ({ digest, counts, signals }) =>
    `${digest} ${Object.values(counts).reduce((sum, count) => sum + count, 0)} signals${signals ? ' with the set' : ''}`,
  'indicator/value': ({ indicator, value, status, baseStatus }) =>
    `${indicator} ${value} ${status}${baseStatus ? ` (base ${baseStatus})` : ''}`,
  'decision/asked': ({ topic, about, where }) => `${topic} on ${about} asked in ${where}`,
  verdict: ({ status, verdict }) => `${status} ${verdict}`,
  finding: ({ finding }) => `${finding.effect} ${finding.kind} ${finding.fingerprint}`,
  'decision/answered': ({ verb, author, valid, because }) =>
    `${verb} by @${author}${valid ? '' : ` ignored: ${because ?? 'unknown'}`}`,
  'decision/resolved': ({ topic, state, chosen, by }) =>
    `${topic} ${state} ${chosen.join(',')} by ${by}`.replace(/\s+/g, ' '),
  'agent/task': ({ stage, task, outcome, checks }) =>
    `${stage} ${task.kind} ${task.id} ${outcome}${checks ? ` checks ${checks}` : ''}`,
  'agent/report': (payload) =>
    `${payload.stage} ${payload.agent} ${payload.outcome}${reportOf(payload.reports?.at(-1), payload.checks)}${spentOf(payload)}`,
  write: ({ kind, outcome, as, reason }) =>
    `${kind} ${outcome}${as === 'person' ? ' as person' : ''}${reason ? `: ${reason}` : ''}`,
  'work/limited': ({ kind, reason, until }) =>
    `${kind} limited: ${reason}${until ? ` until ${until}` : ''}`,
  'work/stuck': ({ kind, startedAt, deadlineAt }) =>
    `${kind} stuck: started ${startedAt}, past its deadline ${deadlineAt}`,
  'work/classified': ({ workType, source, reason, recipe }) =>
    `${workType} by ${source} (${reason}), recipe ${recipe}`,
  'rank/result': ({ use, order }) => `${use} ranked ${order.join(' > ')}`,
  'improve/declined': ({ rule, fingerprints, outcome, reason }) =>
    `${rule} ${outcome} (${fingerprints.length} signals): ${reason}`,
  'pull/outcome': ({ outcome, origin, rule, by }) =>
    `${outcome} ${origin}${rule ? ` ${rule}` : ''}${revertedBy(by)}`,
  notification: ({ reason, channel, outcome, digest, error }) =>
    `${reason} ${outcome} to ${channel}${digest ? ' in a digest' : ''}${error ? `: ${error}` : ''}`,
  'claim/result': ({ feature, claim, side, result, reason }) =>
    `${feature} "${claim}" ${result} on the ${side}${reason ? `: ${reason}` : ''}`,
  'smoke/result': ({ name, side, result, reason }) =>
    `${name} ${result} on the ${side}${reason ? `: ${reason}` : ''}`,
  'differential/result': ({ name, input, result, reason }) =>
    `${name}${input ? ` on ${input}` : ''} ${result}${reason ? `: ${reason}` : ''}`,
  'attempt/result': ({ stage, step, strategy, attempts, chosen, skipped }) =>
    `${stage} ${step} ${strategy} ${attempts.length} attempts${chosen === undefined ? '' : ` kept ${chosen}`}${skipped ? `, ${skipped.attempts} skipped: ${skipped.reason}` : ''}`,
  'recipe/result': ({ stage, recipe, steps }) =>
    `${stage} ${recipe}: ${steps.map((each) => `${each.step} ${each.status}`).join(', ')}`,
  'tradeoff/result': ({ net, class: netClass, offsets, requirements = [], decision, intent }) =>
    `net ${net} ${netClass}, ${offsets.filter((each) => each.applied).length} offsets applied, ${requirements.filter((each) => each.met === false).length} requirements unmet${decision ? ', asked' : ''}${intent ? `, intent ${intent.justified}` : ''}`,
  'release/candidate': ({ version, bump, pulls }) =>
    `candidate ${version} (${bump}), ${pulls.length} pull requests`,
  'release/verified': ({ version, pack }) =>
    `verified ${version}: ${pack.map((each) => `${each.id} ${each.status}`).join(', ') || 'no package smoke'}`,
  'release/published': ({ tag, commit }) => `released ${tag} at ${commit.slice(0, 7)}`,
  'storage/pruned': ({ by, stores }) =>
    `${by} removed ${stores.map((each) => `${each.removed} from ${each.store}`).join(', ')}`,
  'daemon/exit': ({ pid, reason, signal, message, update }) =>
    `daemon ${pid} ${signal ?? reason}${update ? ` ${update.from.slice(0, 12)} -> ${update.to.slice(0, 12)} ${update.outcome}` : ''}${message ? `: ${message}` : ''}`,
};

function revertedBy(by: EventPayload<'pull/outcome'>['by']): string {
  if (by?.pull !== undefined) return ` by #${by.pull}`;
  return by?.commit ? ` by ${by.commit.slice(0, 7)}` : '';
}

function reportOf(
  report: { task: { kind: string }; status: string } | undefined,
  checks: string | undefined,
): string {
  if (!report) return '';
  return ` ${report.task.kind} ${report.status}${checks ? ` checks ${checks}` : ''}`;
}

function detailOf(event: RunEvent): string {
  const render = details[event.kind] as ((payload: unknown) => string) | undefined;
  return render ? render(event.payload) : '';
}

/** A metered call's cost; a subscription call is paid flat and says so. */
function spentOf(payload: EventPayload<'agent/report'>): string {
  if (billingModeOf(payload) === 'subscription') return ' (subscription)';
  return payload.usage?.costUsd === undefined ? '' : ` $${payload.usage.costUsd.toFixed(2)}`;
}
