import { benchBaseline, reportArtifacts, type ArtifactSource } from '@tolva/core';

/**
 * The head's artifacts as the base reads them: only `tolva-bench`, with the base's benchmarks CI
 * measured beside the head's on the same runner; the base has no other artifact of its own.
 */
export function baselineArtifacts(artifacts: ArtifactSource): ArtifactSource {
  return {
    async get(name) {
      if (name !== reportArtifacts.bench) return undefined;
      const files = [...((await artifacts.get(name)) ?? [])].flatMap(([path, text]) => {
        const baseline = benchBaseline(text);
        return baseline ? [[path, baseline] as const] : [];
      });
      return files.length > 0 ? new Map(files) : undefined;
    },
  };
}
