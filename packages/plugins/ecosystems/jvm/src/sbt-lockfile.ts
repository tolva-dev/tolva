import type { FileSystem, Locked, LockfileSpec } from '@tolva/plugin';

type Dependency = { org?: unknown; name?: unknown; version?: unknown; configurations?: unknown };

const moduleId = /"([^"]+)"\s*(%%%|%%|%)\s*"([^"]+)"\s*%/g;

/**
 * build.sbt.lock of the sbt-dependency-lock plugin, expected where project/plugins.sbt adds the
 * plugin. sbt resolves one version of a module per configuration, so a dependency's configurations
 * are its environment.
 */
export const sbtLockfile: LockfileSpec = {
  path: 'build.sbt.lock',
  packageManager: 'sbt',
  parse: sbtLocked,
  expected: async (fs) =>
    ((await fs.read('project/plugins.sbt')) ?? '').includes('sbt-dependency-lock')
      ? ['build.sbt.lock']
      : [],
  unlocked: async (text, fs) => {
    const locked = sbtLocked(text).map(({ name }) => name);
    const declared = await declarations(fs);
    const isLocked = ({ id, crossBuilt }: Declared) =>
      locked.some((name) => (crossBuilt ? name.startsWith(`${id}_`) : name === id));
    return [...new Set(declared.filter((each) => !isLocked(each)).map(({ id }) => id))].toSorted();
  },
};

/** The `org:name` and version of each dependency of a build.sbt.lock. */
function sbtLocked(text: string): Locked[] {
  const lock = JSON.parse(text) as { dependencies?: Dependency[] };
  return (lock.dependencies ?? []).flatMap(({ org, name, version, configurations }) => {
    if (typeof org !== 'string' || typeof name !== 'string' || typeof version !== 'string')
      return [];
    const environment = Array.isArray(configurations) ? configurations.join(',') : '';
    return [{ name: `${org}:${name}`, version, ...(environment && { environment }) }];
  });
}

interface Declared {
  id: string;
  /** `%%` and `%%%` append the Scala (and platform) suffix to the artifact name. */
  crossBuilt: boolean;
}

async function declarations(fs: FileSystem): Promise<Declared[]> {
  const text = (await fs.read('build.sbt')) ?? '';
  return [...text.matchAll(moduleId)].map(([, org = '', operator = '', name = '']) => ({
    id: `${org}:${name}`,
    crossBuilt: operator !== '%',
  }));
}
