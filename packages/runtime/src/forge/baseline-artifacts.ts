import { benchBaseline, noArtifacts, reportArtifacts, type ArtifactSource } from '@tolva/core';

/**
 * The artifacts the base is measured with: `tolva-bench` from the head's, with the base's benchmarks
 * CI measured beside the head's on the same runner, and every other artifact from the base's own CI
 * (the bundle its default-branch run uploaded), so coverage and test results compare like for like.
 */
export function baselineArtifacts(
  head: ArtifactSource,
  own: ArtifactSource = noArtifacts,
): ArtifactSource {
  return {
    get: (name) => (name === reportArtifacts.bench ? benchOfBase(head) : own.get(name)),
  };
}

async function benchOfBase(head: ArtifactSource) {
  const files = [...((await head.get(reportArtifacts.bench)) ?? [])].flatMap(([path, text]) => {
    const baseline = benchBaseline(text);
    return baseline ? [[path, baseline] as const] : [];
  });
  return files.length > 0 ? new Map(files) : undefined;
}
