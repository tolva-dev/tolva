import type { ReleaseHistorySource } from '@tolva/core';
import { packageReleaseLookup, releaseCacheDir } from '@tolva/runtime/tools/releases.ts';
import manifest from '../../../../../package.json' with { type: 'json' };
import { checkoutUpdate } from './checkout.ts';
import type { Exec } from './exec.ts';
import { packageUpdate } from './package.ts';
import { codeSource } from './source.ts';
import type { FindUpdate } from './update.ts';

export interface FindSources {
  script: string;
  repositories: readonly string[];
  registries: readonly ReleaseHistorySource[];
  env: Record<string, string | undefined>;
  home: string;
  exec: Exec;
}

/** How this daemon finds its own updates, or why it cannot. */
export async function findUpdateFor(sources: FindSources): Promise<FindUpdate | string> {
  const installed = { name: manifest.name, version: manifest.version };
  const source = await codeSource({ ...sources, installed });
  if (source.kind === 'none') return source.reason;
  if (source.kind === 'checkout') return checkoutUpdate(source.root, sources.exec);
  const lookup = packageReleaseLookup({ dir: releaseCacheDir(sources.env, sources.home) });
  return packageUpdate(source, { ...sources, lookup });
}
