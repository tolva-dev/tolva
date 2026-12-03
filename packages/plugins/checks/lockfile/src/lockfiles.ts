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
  const read = await Promise.all(
    parsers.map(async (spec) => {
      const text = await fs.read(spec.path);
      return text === undefined ? [] : lockfileOf(spec, text, fs);
    }),
  );
  return read.flat();
}

/** The ecosystems' lockfiles that come with a parser. */
export function parseable(ecosystems: readonly Ecosystem[]): ParseableSpec[] {
  return ecosystems
    .flatMap((ecosystem) => ecosystem.lockfiles ?? [])
    .flatMap((spec) => (spec.parse ? [{ ...spec, parse: spec.parse }] : []));
}

type ParseableSpec = LockfileSpec & Required<Pick<LockfileSpec, 'parse'>>;

async function lockfileOf(
  { path, packageManager, parse, declared }: ParseableSpec,
  text: string,
  fs: FileSystem,
): Promise<Lockfile[]> {
  try {
    const packages = parse(text);
    return [
      { path, packageManager, packages, ...(declared && { declared: await declared(text, fs) }) },
    ];
  } catch {
    return [];
  }
}
