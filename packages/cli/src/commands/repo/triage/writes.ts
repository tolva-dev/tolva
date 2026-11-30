import { ideaTopic, triageLabels, usage, type Write, type WriteOf } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { TriageResult } from './verdict.ts';

/** The comment marker name: a later triage of the same idea updates the comment in place. */
export const triageMarker = 'triage';

const headings: Readonly<Record<TriageResult['classification'], string>> = {
  'in-scope': 'In scope',
  'non-goal': 'A non-goal',
  duplicate: 'A duplicate',
  bug: 'A bug report',
};

/** Pure: the comment, then the label that marks the idea triaged, both guarded by its labels. */
export function triageWrites(idea: Issue, result: TriageResult): Write[] {
  const subject = { kind: 'issue' as const, number: idea.number };
  const common = { subject, expected: { labels: idea.labels }, ...tolva };
  const comment: WriteOf<'summary-comment'> = {
    ...common,
    kind: 'summary-comment',
    payload: { marker: triageMarker, body: triageComment(result) },
  };
  const add = [triageLabels[result.classification]];
  const label: WriteOf<'label'> = { ...common, kind: 'label', payload: { add, remove: [] } };
  return [comment, label];
}

/** Pure: what triage tells the owner. The rationale and reproduction are rendered model text. */
export function triageComment(result: TriageResult): string {
  return [
    `**Triage: ${heading(result)}**`,
    result.rationale,
    ...(result.reproduction === null ? [] : [`Reproduction:\n\n${result.reproduction}`]),
    'tolva starts no work from a triage. An owner decides what happens next with ' +
      `${usage(ideaTopic, 'reason')}.`,
  ].join('\n\n');
}

function heading({ classification, duplicateOf }: TriageResult): string {
  const base = headings[classification];
  return duplicateOf === null ? base : `${base} of #${duplicateOf}`;
}

const tolva = { as: 'tolva', source: { command: 'repo:triage' } } as const;
