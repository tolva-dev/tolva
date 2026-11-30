import type { ArtifactFiles, ArtifactSource, CiProvider } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { CommandContext } from '../cli/command.ts';
import { nodeFileSystem } from '../git/filesystem.ts';
import { gitOrUndefined } from '../git/git.ts';
import { loadRegistry } from '../plugins.ts';

type ArtifactContext = Pick<CommandContext, 'cwd' | 'env' | 'config'>;

/** A commit's CI contract artifacts from the CI providers detected for the repository, in order. */
export async function ciArtifacts(
  ctx: ArtifactContext,
  forge: Pick<ForgeView, 'api'> | undefined,
  sha: string,
): Promise<ArtifactSource> {
  const providers = await detectedProviders(ctx);
  const remote = (await gitOrUndefined(ctx.cwd, ['remote', 'get-url', 'origin']))?.trim();
  const settings = ctx.config.owner?.ci ?? {};
  const sources = providers.map((provider) =>
    provider.artifacts({
      sha,
      remote,
      forge: forge?.api,
      env: ctx.env,
      settings: settings[provider.id],
    }),
  );
  return firstArtifacts(sources);
}

/** Each artifact from the first source that has it; a source that fails counts as having none. */
export function firstArtifacts(sources: readonly ArtifactSource[]): ArtifactSource {
  const cache = new Map<string, Promise<ArtifactFiles | undefined>>();
  const first = (name: string) =>
    sources.reduce<Promise<ArtifactFiles | undefined>>(
      async (found, source) => (await found) ?? source.get(name).catch(() => undefined),
      Promise.resolve(undefined),
    );
  return {
    get: (name) => {
      if (!cache.has(name)) cache.set(name, first(name));
      return cache.get(name) as Promise<ArtifactFiles | undefined>;
    },
  };
}

type ArtifactProvider = CiProvider & Required<Pick<CiProvider, 'artifacts'>>;

async function detectedProviders(ctx: ArtifactContext): Promise<ArtifactProvider[]> {
  const fs = nodeFileSystem(ctx.cwd);
  const readers = (await loadRegistry(ctx)).ci.filter(
    (provider): provider is ArtifactProvider => !!provider.artifacts,
  );
  const detected = await Promise.all(readers.map((provider) => provider.detect(fs)));
  return readers.filter((_, index) => detected[index]);
}
