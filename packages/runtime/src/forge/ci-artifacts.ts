import {
  bundleArtifact,
  type ArtifactFiles,
  type ArtifactSource,
  type CiArtifactContext,
  type CiProvider,
} from '@tolva/core';
import { nestedArtifacts } from '../measure/bundle.ts';
import type { ForgeView } from '@tolva/forge';
import type { CommandContext } from '../cli/command.ts';
import { nodeFileSystem } from '../git/filesystem.ts';
import { gitOrUndefined } from '../git/git.ts';

export type ArtifactContext = Pick<CommandContext, 'cwd' | 'env' | 'config'>;

/** A commit's CI contract artifacts from the CI providers detected for the repository, in order. */
export async function ciArtifacts(
  ctx: ArtifactContext,
  forge: Pick<ForgeView, 'api'> | undefined,
  sha: string,
): Promise<ArtifactSource> {
  const [providers, context] = await Promise.all([
    detectedProviders(ctx),
    contextOf(ctx, forge, sha),
  ]);
  const sources = providers.map((provider) =>
    provider.artifacts({ ...context, settings: settingsOf(ctx, provider) }),
  );
  return withBundled(firstArtifacts(sources));
}

/** Whether a detected CI still runs for the commit; a provider that cannot tell counts as done. */
export async function ciRunning(
  ctx: ArtifactContext,
  forge: Pick<ForgeView, 'api'> | undefined,
  sha: string,
): Promise<boolean> {
  const [providers, context] = await Promise.all([
    detectedProviders(ctx),
    contextOf(ctx, forge, sha),
  ]);
  const answers = providers.map((provider) =>
    (
      provider.running?.({ ...context, settings: settingsOf(ctx, provider) }) ??
      Promise.resolve(false)
    ).catch(() => false),
  );
  return (await Promise.all(answers)).some(Boolean);
}

export async function contextOf(
  ctx: ArtifactContext,
  forge: Pick<ForgeView, 'api'> | undefined,
  sha: string,
): Promise<Omit<CiArtifactContext, 'settings'>> {
  const remote = (await gitOrUndefined(ctx.cwd, ['remote', 'get-url', 'origin']))?.trim();
  return { sha, remote, forge: forge?.api, env: ctx.env };
}

export function settingsOf(ctx: ArtifactContext, provider: CiProvider): unknown {
  return (ctx.config.owner?.ci ?? {})[provider.id];
}

/**
 * Each artifact as uploaded under its own name, or else from the `tolva-measure` bundle the
 * generated measure job uploads, where it sits under `<name>/`.
 */
export function withBundled(source: ArtifactSource): ArtifactSource {
  const bundled = async (name: string) => {
    const files = name === bundleArtifact ? undefined : await source.get(bundleArtifact);
    return files && nestedArtifacts(files).get(name);
  };
  return { get: async (name) => (await source.get(name)) ?? bundled(name) };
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

type Reading<K extends keyof CiProvider> = CiProvider & Required<Pick<CiProvider, K>>;

/** The CI providers detected for the repository that implement the capability. */
export async function detectedProviders<K extends 'artifacts' | 'failedLogs' = 'artifacts'>(
  ctx: ArtifactContext,
  capability: K = 'artifacts' as K,
): Promise<Reading<K>[]> {
  const fs = nodeFileSystem(ctx.cwd);
  const readers = (await ciProviders(ctx)).filter(
    (provider): provider is Reading<K> => !!provider[capability],
  );
  const detected = await Promise.all(readers.map((provider) => provider.detect(fs)));
  return readers.filter((_, index) => detected[index]);
}

/** The CI providers of the built-ins and the configured plugins, in load order. */
async function ciProviders(ctx: ArtifactContext): Promise<CiProvider[]> {
  const configured = [...(ctx.config.owner?.plugins ?? []), ...(ctx.config.repo?.plugins ?? [])];
  // Loaded on use: the plugin registry pulls every built-in module, which CLI startup must not,
  // and which only configured plugins need; the built-in CI plugins alone are light.
  if (configured.length === 0) {
    const { ciPlugins } = await import('../builtins/ci.ts');
    return ciPlugins.flatMap((plugin) => plugin.ci ?? []);
  }
  const { loadRegistry } = await import('../plugins.ts');
  return (await loadRegistry(ctx)).ci;
}
