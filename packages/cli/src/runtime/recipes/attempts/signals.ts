/** The stage's own measurement of a tree: the fingerprints of the signals its checks find there. */
export type SignalProbe = (path: string) => Promise<readonly string[]>;

/**
 * Counts the signals an attempt's tree has that the reference tree (the work so far) does not,
 * measuring the reference once, the first time an attempt is counted. Without a probe, or when a
 * measurement fails (a fresh attempt worktree has no installed dependencies, so a check that needs
 * them fails there), the count is missing: undefined, never 0, so it cannot pass for the best.
 */
export function newSignalCounter(
  probe: SignalProbe | undefined,
  reference: string,
): (tree: string) => Promise<number | undefined> {
  let before: Promise<ReadonlySet<string> | undefined> | undefined;
  return async (tree) => {
    if (!probe) return undefined;
    before ??= fingerprintsIn(probe, reference);
    const known = await before;
    const found = await fingerprintsIn(probe, tree);
    if (!known || !found) return undefined;
    return [...found].filter((fingerprint) => !known.has(fingerprint)).length;
  };
}

async function fingerprintsIn(probe: SignalProbe, path: string) {
  return probe(path).then(
    (found) => new Set(found),
    () => undefined,
  );
}
