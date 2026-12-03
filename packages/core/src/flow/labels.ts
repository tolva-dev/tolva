import type { TriageClass } from '@tolva/plugin';

/** A label tolva writes, with how it looks when the forge has to create it. */
export interface LabelDefinition {
  name: string;
  /** Six hex digits, no leading `#`. */
  color: string;
  description: string;
}

export const needsHumanLabel = 'tolva:needs-human';

/** Where a pull request is in Land; at most one of these is on it at a time. */
export const landLabels = {
  queued: 'tolva:queued',
  updating: 'tolva:updating',
  merging: 'tolva:merging',
} as const;

export type LandProgress = keyof typeof landLabels;

export const progressLabels: readonly string[] = Object.values(landLabels);

/** The intake and discussion labels on issues. */
export const ideaLabel = 'tolva:idea';
export const discussingLabel = 'tolva:discussing';
/** A triaged idea an owner parked: it stays open without discussion until they answer again. */
export const parkedLabel = 'tolva:parked';
/** An idea whose spec an owner approved: its discussion is over and planning comes next. */
export const specApprovedLabel = 'tolva:spec-approved';
/** An approved idea whose feature pull request tolva opened: merging it approves the goals. */
export const featuresProposedLabel = 'tolva:features-proposed';
/** An approved idea whose feature pull request merged: its features are `goal`, planning next. */
export const featuresGoalLabel = 'tolva:features-goal';
/** On a goal idea once every planned issue is open, and on each planned issue itself. */
export const plannedLabel = 'tolva:planned';
/** On a planned issue whose implementation went over its diff budget: its idea is planned again. */
export const replanLabel = 'tolva:replan';

/** The label triage leaves on an idea, one per class; any of them marks the idea triaged. */
export const triageLabels = {
  'in-scope': 'tolva:triage:in-scope',
  'non-goal': 'tolva:triage:non-goal',
  duplicate: 'tolva:triage:duplicate',
  bug: 'tolva:triage:bug',
} as const satisfies Record<TriageClass, string>;

export const labelDefinitions: readonly LabelDefinition[] = [
  { name: landLabels.queued, color: 'c5def5', description: 'tolva: waiting in the merge train' },
  { name: landLabels.updating, color: 'fbca04', description: 'tolva: bringing the base in' },
  { name: landLabels.merging, color: '0e8a16', description: 'tolva: merging the verified head' },
  { name: needsHumanLabel, color: 'd93f0b', description: 'tolva: needs a decision from a person' },
  { name: triageLabels['in-scope'], color: '0e8a16', description: 'tolva: idea fits the purpose' },
  { name: triageLabels['non-goal'], color: 'e4e669', description: 'tolva: idea is a non-goal' },
  { name: triageLabels.duplicate, color: 'cfd3d7', description: 'tolva: idea is a duplicate' },
  { name: triageLabels.bug, color: 'd73a4a', description: 'tolva: a bug report, not an idea' },
  { name: discussingLabel, color: '1d76db', description: 'tolva: an idea in Build discussion' },
  { name: parkedLabel, color: 'bfd4f2', description: 'tolva: an idea parked by its owners' },
  { name: specApprovedLabel, color: '0e8a16', description: 'tolva: an idea with an approved spec' },
  {
    name: featuresProposedLabel,
    color: 'c2e0c6',
    description: 'tolva: feature pull request open for the spec',
  },
  { name: featuresGoalLabel, color: '0e8a16', description: 'tolva: spec features merged as goal' },
  {
    name: plannedLabel,
    color: '5319e7',
    description: 'tolva: planned into one issue per pull request',
  },
  {
    name: replanLabel,
    color: 'e99695',
    description: 'tolva: over its diff budget; the idea is planned again',
  },
];

/** The definitions of the labels tolva knows, for the ones named. */
export function definitionsOf(names: readonly string[]): LabelDefinition[] {
  return labelDefinitions.filter((definition) => names.includes(definition.name));
}

/** The progress label a pull request carries, the first when several are there. */
export function progressOn(labels: readonly string[]): string | undefined {
  return progressLabels.find((label) => labels.includes(label));
}

/**
 * The label change that leaves exactly `want` of the progress labels (none when undefined), plus
 * `extra` to add; undefined when the labels already are so.
 */
export function progressChange(
  labels: readonly string[],
  want: string | undefined,
  extra: readonly string[] = [],
): { add: string[]; remove: string[] } | undefined {
  const add = [...(want ? [want] : []), ...extra].filter((label) => !labels.includes(label));
  const remove = progressLabels.filter((label) => label !== want && labels.includes(label));
  return add.length + remove.length > 0 ? { add, remove } : undefined;
}

/** The labels once the change is made: removed ones gone, added ones last. */
export function withLabelChange(
  labels: readonly string[],
  { add, remove }: { add: readonly string[]; remove: readonly string[] },
): string[] {
  return [...labels.filter((label) => !remove.includes(label) && !add.includes(label)), ...add];
}
