/** Where a report's `changes` and the actual diff disagree; shown to people, never a gate. */
export interface ChangeMismatch {
  /** Changed in the diff but not listed in the report. */
  unlisted: string[];
  /** Listed in the report but not changed in the diff. */
  unchanged: string[];
}

/** Pure: compares the paths a report lists with the paths the diff changed. */
export function changesVsDiff(
  changes: readonly { path: string }[],
  changed: readonly string[],
): ChangeMismatch {
  const listed = changes.map((change) => change.path);
  return {
    unlisted: changed.filter((path) => !listed.includes(path)),
    unchanged: [...new Set(listed)].filter((path) => !changed.includes(path)),
  };
}

export function hasMismatch({ unlisted, unchanged }: ChangeMismatch): boolean {
  return unlisted.length > 0 || unchanged.length > 0;
}
