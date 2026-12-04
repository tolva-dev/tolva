import type { FileSystem, Locked, LockfileSpec } from '@tolva/plugin';

type Package = { name?: unknown; version?: unknown } | null;
type ComposerLock = Partial<Record<'packages' | 'packages-dev', Package[]>>;
type ComposerJson = { type?: unknown } & Partial<Record<'require' | 'require-dev', object>>;

/** Platform requirements Composer checks against the system rather than locking. */
const platform = /^(php|hhvm|composer|composer-(plugin|runtime)-api|ext-.+|lib-.+)$/i;

/**
 * composer.lock, expected beside a `project` composer.json that requires packages: a library
 * leaves the versions to the applications that install it, so it often commits none.
 */
export const composerLock: LockfileSpec = {
  path: 'composer.lock',
  packageManager: 'composer',
  parse: composerPackages,
  expected: async (fs) => {
    const manifest = await manifestOf(fs);
    return manifest?.type === 'project' && required(manifest).length > 0 ? ['composer.lock'] : [];
  },
  unlocked: async (text, fs) => {
    const locked = new Set(composerPackages(text).map(({ name }) => name.toLowerCase()));
    const manifest = await manifestOf(fs);
    return manifest ? required(manifest).filter((name) => !locked.has(name.toLowerCase())) : [];
  },
};

/** The `packages` and `packages-dev` of a composer.lock, without the `v` of a tag. */
function composerPackages(text: string): Locked[] {
  return lockedOf(JSON.parse(text)).map(({ name, version }) => ({
    name,
    version: version.replace(/^v/, ''),
  }));
}

/** The packages of a parsed composer.lock, at their versions as written. */
export function lockedOf(json: unknown): Locked[] {
  const lock = json as ComposerLock;
  return [...(lock.packages ?? []), ...(lock['packages-dev'] ?? [])].flatMap((entry) =>
    typeof entry?.name === 'string' && typeof entry.version === 'string'
      ? [{ name: entry.name, version: entry.version }]
      : [],
  );
}

async function manifestOf(fs: FileSystem): Promise<ComposerJson | undefined> {
  const text = await fs.read('composer.json');
  try {
    return text === undefined ? undefined : (JSON.parse(text) as ComposerJson);
  } catch {
    return undefined;
  }
}

function required(manifest: ComposerJson): string[] {
  const names = [manifest.require, manifest['require-dev']].flatMap((each) =>
    Object.keys(each ?? {}),
  );
  return names.filter((name) => !platform.test(name));
}
