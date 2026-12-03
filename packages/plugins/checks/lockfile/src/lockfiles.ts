import type {
  DeclaredPackages,
  Ecosystem,
  FileSystem,
  Locked,
  LockfileSpec,
  Provider,
} from '@tolva/core';

export interface Lockfile {
  path: string;
  packageManager: string;
  packages: Locked[];
  /** What it records of the repository's manifests, when its ecosystem reads that. */
  declared?: DeclaredPackages;
}

/** Every lockfile of the commit with a parser; an unreadable one is left out. */
export const lockfiles: Provider<Lockfile[]> = {
  id: 'lockfiles',
  run: ({ fs, ecosystems }) => readLockfiles(fs, ecosystems),
};

/** The lockfiles at the root that the ecosystems parse. */
export async function readLockfiles(
  fs: FileSystem,
  ecosystems: readonly Ecosystem[],
): Promise<Lockfile[]> {
  const parsers = parseable(ecosystems);
  const texts = await Promise.all(parsers.map(({ path }) => fs.read(path)));
  return parsers.flatMap((spec, index) => {
    const text = texts[index];
    return text === undefined ? [] : lockfileOf(spec, text);
  });
}

/** The ecosystems' lockfiles that come with a parser. */
export function parseable(ecosystems: readonly Ecosystem[]): ParseableSpec[] {
  return ecosystems
    .flatMap((ecosystem) => ecosystem.lockfiles ?? [])
    .flatMap((spec) => (spec.parse ? [{ ...spec, parse: spec.parse }] : []));
}

type ParseableSpec = LockfileSpec & Required<Pick<LockfileSpec, 'parse'>>;

function lockfileOf({ path, packageManager, parse, declared }: ParseableSpec, text: string) {
  try {
    const packages = parse(text);
    return [{ path, packageManager, packages, ...(declared && { declared: declared(text) }) }];
  } catch {
    return [];
  }
}
