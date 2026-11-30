import type { IntentRules, Write } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import { commentWrites } from '../../../runtime/edits/intents.ts';
import { editNotes } from '../../../runtime/edits/notes.ts';
import { pullWrite } from '../../../runtime/writer/build.ts';
import { needsHumanLabel } from '../land/index.ts';
import type { PushMode, PushOutcome } from './push.ts';

export const reviseSource = { command: 'stage:revise' };

/** The label and the escalation comment that hand a pull request to a person. */
export function escalateWrites(pull: PullRequestDetails, message: string): Write[] {
  const at = { number: pull.number, head: pull.headSha };
  return [
    pullWrite('label', at, { add: [needsHumanLabel], remove: [] }, reviseSource),
    pullWrite('summary-comment', at, { marker: 'revise-escalation', body: message }, reviseSource),
  ];
}

/**
 * The push, the attempt comment with the agent's notes, an escalation for a conflict, and the
 * agent's comments. A blocked agent hands the pull request to a person instead, without spending
 * an attempt.
 */
export function pushWrites(
  pull: PullRequestDetails,
  mode: PushMode,
  prepared: PushOutcome,
  rules: IntentRules,
): Write[] {
  const at = { number: pull.number, head: pull.headSha };
  if (prepared.outcome === 'blocked') return blockedWrites(pull, mode, prepared, rules);
  const lease = { head: pull.headSha, ref: pull.headSha };
  const push =
    prepared.outcome === 'ready' && prepared.sha
      ? [pullWrite('push', at, { branch: pull.headRef, commit: prepared.sha }, reviseSource, lease)]
      : [];
  const body = withNotes(`tolva revise (${mode}): ${prepared.detail}.`, prepared, rules);
  const comment = pullWrite('comment', at, { body, head: pull.headSha }, reviseSource);
  const conflict = `tolva could not resolve the conflict: ${prepared.detail}.`;
  const escalation = prepared.outcome === 'conflict' ? escalateWrites(pull, conflict) : [];
  return [...push, comment, ...escalation, ...intentWrites(pull, prepared, rules)];
}

function blockedWrites(
  pull: PullRequestDetails,
  mode: PushMode,
  prepared: PushOutcome,
  rules: IntentRules,
): Write[] {
  const at = { number: pull.number, head: pull.headSha };
  const stopped = `tolva revise (${mode}) stopped on this head: the agent is blocked and needs a person.`;
  const body = withNotes(stopped, prepared, rules);
  return [
    pullWrite('label', at, { add: [needsHumanLabel], remove: [] }, reviseSource),
    pullWrite('comment', at, { body, head: pull.headSha, blocked: true }, reviseSource),
    ...intentWrites(pull, prepared, rules),
  ];
}

function withNotes(line: string, { edit }: PushOutcome, rules: IntentRules): string {
  const notes = edit ? editNotes(edit.edit, edit.files, rules) : '';
  return notes ? `${line}\n\n${notes}` : line;
}

function intentWrites(pull: PullRequestDetails, { edit }: PushOutcome, rules: IntentRules) {
  if (!edit) return [];
  const at = { number: pull.number, head: pull.headSha };
  return commentWrites(at, edit.edit, { source: reviseSource, rules });
}
