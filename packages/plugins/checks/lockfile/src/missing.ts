import {
  outputOf,
  signalOf,
  type Ecosystem,
  type FileSystem,
  type FixCommand,
  type LockfileSpec,
  type Provider,
  type Rule,
} from '@tolva/core';
import { rootSync } from './commands.ts';

export interface MissingLockfile {
  path: string;
  packageManager: string;
}

/** Lockfiles the manifests call for that the commit does not have. */
export const missingLockfiles: Provider<MissingLockfile[]> = {
  id: 'missing-lockfiles',
  run: async ({ fs, ecosystems }) => {
    const specs = (ecosystems ?? []).flatMap((each) => each.lockfiles ?? []);
    const found = await Promise.all(specs.map((spec) => missingOf(spec, fs)));
    return found.flat();
  },
};

export const missingLockfile: Rule = {
  id: 'lockfile/missing',
  summary: 'Manifests that call for a lockfile the repository does not commit',
  aspect: 'reliability',
  severity: 'medium',
  uses: [missingLockfiles.id],
  detect: (input) =>
    outputOf(input, missingLockfiles).map(({ path, packageManager }) =>
      signalOf(missingLockfile, 'lockfile', {
        target: { kind: 'file', id: path },
        location: { path },
        message: `${path} is missing: the manifests resolve differently on every install without it`,
        value: { packageManager },
        key: [path],
        fixable: rootSync(input.ecosystems ?? [], packageManager, path) ? 'deterministic' : 'none',
      }),
    ),
  fix: async (signal, { ecosystems = [] }) =>
    syncOf(ecosystems, signal.value.packageManager, signal.location?.path),
};

/** The package manager's sync for a signal naming it and a lockfile path. */
export function syncOf(
  ecosystems: readonly Ecosystem[],
  packageManager: unknown,
  path?: string,
): FixCommand[] {
  if (typeof packageManager !== 'string' || path === undefined) return [];
  return rootSync(ecosystems, packageManager, path) ?? [];
}

async function missingOf(spec: LockfileSpec, fs: FileSystem): Promise<MissingLockfile[]> {
  const paths = [...new Set((await spec.expected?.(fs)) ?? [])];
  const present = await Promise.all(paths.map(async (path) => (await fs.read(path)) !== undefined));
  return paths
    .filter((_, index) => !present[index])
    .map((path) => ({ path, packageManager: spec.packageManager }));
}
