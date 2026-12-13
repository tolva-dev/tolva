import { needsHumanLabel, type IntentRules, type Write } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import { commentWrites } from '@tolva/runtime/edits/intents.ts';
import { editNotes } from '@tolva/runtime/edits/notes.ts';
import { pullWrite } from '@tolva/runtime/writer/build.ts';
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

/** What the repair was for: the failing checks, and the base it saw and how far behind it was. */
export interface PushContext {
  checks?: readonly string[];
  base?: string;
  behind?: number;
}

/**
 * The push, the attempt comment with the agent's notes, an escalation for a conflict, and the
 * agent's comments. A blocked agent hands the pull request to a person instead, without spending
 * an attempt. A base brought in is marked as such, and no attempt either.
 */
export function pushWrites(
  pull: PullRequestDetails,
  mode: PushMode,
  prepared: PushOutcome,
  rules: IntentRules,
  context: PushContext = {},
): Write[] {
  const at = { number: pull.number, head: pull.headSha };
  if (prepared.outcome === 'blocked') return blockedWrites(pull, mode, prepared, rules, context);
  const lease = { head: pull.headSha, ref: pull.headSha };
  const push =
    prepared.outcome === 'ready' && prepared.sha
      ? [pullWrite('push', at, { branch: pull.headRef, commit: prepared.sha }, reviseSource, lease)]
      : [];
  const line = `tolva revise (${mode}): ${prepared.detail}.${behindLine(pull, mode, context)}`;
  const body = withNotes(`${line}${checksLine(context.checks ?? [], prepared)}`, prepared, rules);
  const marked = {
    head: pull.headSha,
    ...baseOf(context),
    ...(mode === 'update' && { update: true }),
  };
  const comment = pullWrite('comment', at, { body, ...marked }, reviseSource);
  const conflict = `tolva could not resolve the conflict: ${prepared.detail}.`;
  const escalation = prepared.outcome === 'conflict' ? escalateWrites(pull, conflict) : [];
  return [...push, comment, ...escalation, ...intentWrites(pull, prepared, rules)];
}

function blockedWrites(
  pull: PullRequestDetails,
  mode: PushMode,
  prepared: PushOutcome,
  rules: IntentRules,
  context: PushContext,
): Write[] {
  const at = { number: pull.number, head: pull.headSha };
  const marked = { head: pull.headSha, ...baseOf(context), blocked: true };
  const stopped = `tolva revise (${mode}) stopped on this head: the agent is blocked and needs a person.`;
  const body = withNotes(stopped, prepared, rules);
  return [
    pullWrite('label', at, { add: [needsHumanLabel], remove: [] }, reviseSource),
    pullWrite('comment', at, { body, ...marked }, reviseSource),
    ...intentWrites(pull, prepared, rules),
  ];
}

function baseOf({ base }: PushContext) {
  return base ? { base } : {};
}

/** How far behind its base an updated branch was. */
function behindLine(pull: PullRequestDetails, mode: PushMode, { behind }: PushContext): string {
  if (mode !== 'update' || !behind) return '';
  const base = pull.baseRef.replaceAll('`', "'");
  return ` The branch was ${behind} commit${behind === 1 ? '' : 's'} behind \`${base}\`.`;
}

/** The failing checks the fix was for, and whose logs the agent had: names only, no log text. */
function checksLine(checks: readonly string[], { logs = [] }: PushOutcome): string {
  if (checks.length === 0) return '';
  const names = (list: readonly string[]) =>
    list.map((name) => `\`${name.replaceAll('`', "'")}\``).join(', ');
  const read = logs.length > 0 ? ` CI logs given to the agent: ${names(logs)}.` : '';
  return `\n\nFailing checks: ${names(checks)}.${read}`;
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
