import type { ArtifactSource } from '@tolva/plugin';

export type { ArtifactFiles, ArtifactSource } from '@tolva/plugin';

export const noArtifacts: ArtifactSource = { get: async () => undefined };

export function staticArtifacts(artifacts: Record<string, Record<string, string>>): ArtifactSource {
  return {
    get: async (name) => (artifacts[name] ? new Map(Object.entries(artifacts[name])) : undefined),
  };
}
