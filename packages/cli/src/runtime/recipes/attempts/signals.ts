/** The stage's own measurement of a tree: the fingerprints of the signals its checks find there. */
export type SignalProbe = (path: string) => Promise<readonly string[]>;

/**
 * Counts the signals an attempt's tree has that the reference tree (the work so far) does not,
 * measuring the reference once, the first time an attempt is counted. Without a probe, or when a
 * measurement fails, an attempt counts 0, so the choice falls to the smaller diff.
 */
export function newSignalCounter(
  probe: SignalProbe | undefined,
  reference: string,
): (tree: string) => Promise<number> {
  let before: Promise<ReadonlySet<string> | undefined> | undefined;
  return async (tree) => {
    if (!probe) return 0;
    before ??= fingerprintsIn(probe, reference);
    const known = await before;
    const found = await fingerprintsIn(probe, tree);
    if (!known || !found) return 0;
    return [...found].filter((fingerprint) => !known.has(fingerprint)).length;
  };
}

async function fingerprintsIn(probe: SignalProbe, path: string) {
  return probe(path).then(
    (found) => new Set(found),
    () => undefined,
  );
}
