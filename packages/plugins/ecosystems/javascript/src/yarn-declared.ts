import type { DeclaredPackages, FileSystem, Locked } from '@tolva/plugin';
import { unique } from './declared.ts';
import { isBerry, yarnEntries, type YarnEntry } from './yarn-entries.ts';

/**
 * The direct dependencies of a yarn.lock: Berry records its workspaces with their dependencies;
 * for v1, the root package.json and its workspaces' declare them.
 */
export async function yarnDeclared(text: string, fs: FileSystem): Promise<DeclaredPackages> {
  const entries = yarnEntries(text);
  return isBerry(text) ? berryDeclared(entries) : resolved(entries, await manifestsOf(fs));
}

interface Manifest {
  name?: string;
  dependencies: [name: string, range: string][];
}

function berryDeclared(entries: YarnEntry[]): DeclaredPackages {
  const workspaces = entries.filter((entry) =>
    entry.descriptors.some((each) => each.includes('@workspace:')),
  );
  return resolved(
    entries,
    workspaces.map((entry) => ({
      name: nameOf(entry.descriptors[0] ?? '', '@workspace:'),
      dependencies: entry.dependencies,
    })),
  );
}

/** Each declared dependency at the version its descriptor resolves to; workspaces are not. */
function resolved(entries: YarnEntry[], manifests: Manifest[]): DeclaredPackages {
  const versions = new Map(
    entries.flatMap((entry) => entry.descriptors.map((each) => [each, entry.version] as const)),
  );
  const workspace = new Set(manifests.flatMap((each) => (each.name ? [each.name] : [])));
  const direct = manifests
    .flatMap((each) => each.dependencies)
    .filter(([name, range]) => !workspace.has(name) && !range.startsWith('workspace:'))
    .flatMap(([name, range]): Locked[] => {
      const version = versions.get(`${name}@${range}`) ?? versions.get(`${name}@npm:${range}`);
      return version === undefined ? [] : [{ name, version }];
    });
  return { direct: unique(direct), workspace: [...workspace].toSorted() };
}

const sections = ['dependencies', 'devDependencies', 'optionalDependencies'];

/** The root package.json and those of the workspaces it names. */
async function manifestsOf(fs: FileSystem): Promise<Manifest[]> {
  const root = parse(await fs.read('package.json'));
  const workspaces = root?.workspaces;
  const patterns = Array.isArray(workspaces) ? workspaces : (workspaces?.packages ?? []);
  const paths = (await Promise.all(patterns.map((each) => fs.glob(`${each}/package.json`)))).flat();
  const members = await Promise.all(paths.map(async (path) => parse(await fs.read(path))));
  return [root, ...members].flatMap((each) => (each ? [manifestOf(each)] : []));
}

interface PackageJson {
  name?: unknown;
  workspaces?: string[] | { packages?: string[] };
  [section: string]: unknown;
}

function manifestOf(json: PackageJson): Manifest {
  const dependencies = sections.flatMap((section) =>
    Object.entries((json[section] ?? {}) as Record<string, unknown>).map(
      ([name, range]): [string, string] => [name, String(range)],
    ),
  );
  return { ...(typeof json.name === 'string' && { name: json.name }), dependencies };
}

function parse(text: string | undefined): PackageJson | undefined {
  try {
    const json: unknown = text === undefined ? undefined : JSON.parse(text);
    return typeof json === 'object' && json !== null ? (json as PackageJson) : undefined;
  } catch {
    return undefined;
  }
}

function nameOf(descriptor: string, protocol: string): string {
  return descriptor.slice(0, descriptor.lastIndexOf(protocol));
}
