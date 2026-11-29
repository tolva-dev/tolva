export type ArtifactFiles = ReadonlyMap<string, string>;

export interface ArtifactSource {
  get(name: string): Promise<ArtifactFiles | undefined>;
}

export const noArtifacts: ArtifactSource = { get: async () => undefined };

export function staticArtifacts(artifacts: Record<string, Record<string, string>>): ArtifactSource {
  return {
    get: async (name) => (artifacts[name] ? new Map(Object.entries(artifacts[name])) : undefined),
  };
}
