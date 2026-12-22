import {
  needsHumanLabel,
  progressChange,
  withLabelChange,
  type Action,
  type Write,
  type WriteExpected,
  type WriteKind,
  type WriteOf,
} from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import { pullWrite } from '@tolva/runtime/writer/build.ts';
import { closeComment } from './close.ts';

/**
 * The writes an action becomes: first the label change that leaves only its progress label (and
 * `tolva:needs-human` on escalation), expecting the labels the action saw, then the step itself,
 * expecting the head and base. A merge clears the progress label once it has merged.
 */
export function landWrites(pull: PullRequestDetails, action: Action): Write[] {
  const source = { command: 'stage:land', action: action.kind };
  const at = { number: pull.number, head: pull.headSha };
  const { labels = [], ...facts } = action.expected;
  const write = <K extends WriteKind>(
    kind: K,
    payload: WriteOf<K>['payload'],
    expected: WriteExpected = facts,
  ) => pullWrite(kind, at, payload, source, expected);
  const extra = action.kind === 'escalate' ? [needsHumanLabel] : [];
  const change = progressChange(labels, action.payload?.progress || undefined, extra);
  const labelled = change ? [write('label', change, { ...facts, labels })] : [];
  const after = change ? withLabelChange(labels, change) : [...labels];
  return [...labelled, ...stepWrites(pull, action, write, after)];
}

type Build = <K extends WriteKind>(
  kind: K,
  payload: WriteOf<K>['payload'],
  expected?: WriteExpected,
) => Write;

function stepWrites(pull: PullRequestDetails, action: Action, write: Build, labels: string[]) {
  if (action.kind === 'label') return [];
  if (action.kind === 'update-base') return [write('update-branch', {})];
  if (action.kind === 'close')
    return [
      write('summary-comment', {
        marker: 'land',
        body: closeComment(pull, action.payload?.rejection ?? ''),
      }),
      write('pull-close', {}),
    ];
  if (action.kind === 'escalate')
    return [
      write('summary-comment', {
        marker: 'land',
        body: `tolva cannot land this pull request: ${action.reason}.`,
      }),
    ];
  const title = `Merge pull request #${pull.number} from ${pull.headRef}`;
  const cleared = progressChange(labels, undefined);
  return [
    write('merge', { sha: pull.headSha, title }),
    ...(cleared ? [write('label', cleared, { labels })] : []),
  ];
}
