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

export const labelDefinitions: readonly LabelDefinition[] = [
  { name: landLabels.queued, color: 'c5def5', description: 'tolva: waiting in the merge train' },
  { name: landLabels.updating, color: 'fbca04', description: 'tolva: bringing the base in' },
  { name: landLabels.merging, color: '0e8a16', description: 'tolva: merging the verified head' },
  { name: needsHumanLabel, color: 'd93f0b', description: 'tolva: needs a decision from a person' },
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
