import { featuresGoalLabel, featuresProposedLabel, type Write, type WriteOf } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { TouchedFeature } from './feature-files.ts';
import type { SpecDraft } from './spec-draft.ts';

/** Pure: the feature pull request's title and body: the spec, the features it touches, the idea. */
export function featuresPull(
  idea: Issue,
  { draft, spec }: { draft: SpecDraft; spec: string },
  features: readonly TouchedFeature[],
) {
  const body = [
    `The owners approved the spec of #${idea.number} (revision \`${spec}\`). This pull request ` +
      'adds its acceptance claims to the feature list as `goal`. **Merging it is the owners’ ' +
      'approval of these features**; closing it leaves them unapproved.',
    `**Goal**: ${draft.goal}`,
    `**Scope**: ${draft.scope}`,
    `**Non-goals**: ${draft.nonGoals}`,
    ['**Features**', '', ...features.map(featureLines)].join('\n'),
    `Refs #${idea.number}`,
  ].join('\n\n');
  return { title: `feat(tolva): goal features for #${idea.number}`, body };
}

/** Pure: the label that marks an idea's feature pull request as opened. */
export function proposedWrite(idea: Issue): Write {
  return labelWrite(idea, { add: [featuresProposedLabel], remove: [] }, 'propose');
}

/** Pure: on the feature pull request's merge, the idea's label swap, then the comment saying so. */
export function mergedWrites(idea: Issue, pull: number, ids: readonly string[]): Write[] {
  const change = { add: [featuresGoalLabel], remove: [featuresProposedLabel] };
  const comment: WriteOf<'comment'> = {
    subject: { kind: 'issue', number: idea.number },
    expected: {},
    ...tolva('merged'),
    kind: 'comment',
    payload: { body: mergedComment(pull, ids) },
  };
  return [labelWrite(idea, change, 'merged'), comment];
}

/** Pure: what tolva says on the idea once its feature pull request merged. */
export function mergedComment(pull: number, ids: readonly string[]): string {
  const named = ids.length > 0 ? ` (${ids.map((id) => `\`${id}\``).join(', ')})` : '';
  return (
    `#${pull} merged: the spec's features${named} are now \`goal\`, and this idea is ` +
    `\`${featuresGoalLabel}\`. Planning the spec into issues comes next and is not built yet.`
  );
}

function featureLines({ id, kind, claims }: TouchedFeature): string {
  const what = kind === 'added' ? 'new' : claims.length > 0 ? 'gains claims' : 'becomes goal';
  return [`- \`${id}\` (${what})`, ...claims.map((claim) => `  - ${claim}`)].join('\n');
}

function labelWrite(idea: Issue, payload: WriteOf<'label'>['payload'], action: string): Write {
  const subject = { kind: 'issue' as const, number: idea.number };
  return { subject, expected: { labels: idea.labels }, ...tolva(action), kind: 'label', payload };
}

function tolva(action: string) {
  return { as: 'tolva', source: { command: 'stage:build', action } } as const;
}
