import type { RepoFacts } from './facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { CiProvider, Ecosystem, Marker } from '../contracts/plugin.ts';

/** What reports facts: the ecosystems' markers and the CI providers that detect themselves. */
export interface FactSources {
  ecosystems?: readonly Pick<Ecosystem, 'markers'>[];
  ci?: readonly Pick<CiProvider, 'id' | 'detect'>[];
}

/** Facts from the ecosystems' markers in load order, then the detected CI providers. */
export async function detectFacts(
  fs: FileSystem,
  { ecosystems = [], ci = [] }: FactSources = {},
): Promise<RepoFacts> {
  const markers = ecosystems.flatMap((ecosystem) => ecosystem.markers ?? []);
  const [present, providers] = await Promise.all([
    Promise.all(markers.map((marker) => isPresent(fs, marker))),
    detectedCi(fs, ci),
  ]);
  return collect([...markers.filter((_, index) => present[index]), ...providers]);
}

/** How many files a glob marker with `firstLine` reads before it gives up. */
const firstLineScanLimit = 200;

async function isPresent(fs: FileSystem, marker: Marker): Promise<boolean> {
  const paths = 'glob' in marker ? await fs.glob(marker.glob) : [marker.file];
  const { firstLine } = marker;
  if (!firstLine) return 'glob' in marker ? paths.length > 0 : await exists(fs, marker.file);
  const heads = await Promise.all(
    paths
      .slice(0, firstLineScanLimit)
      .map(async (path) => (await fs.read(path))?.split('\n', 1)[0]),
  );
  return heads.some((head) => head !== undefined && firstLine.test(head));
}

async function exists(fs: FileSystem, path: string): Promise<boolean> {
  return (await fs.read(path)) !== undefined;
}

async function detectedCi(
  fs: FileSystem,
  ci: readonly Pick<CiProvider, 'id' | 'detect'>[],
): Promise<Marker[]> {
  const detected = await Promise.all(ci.map((provider) => provider.detect(fs)));
  return ci
    .filter((_, index) => detected[index])
    .map((provider) => ({ file: '', fact: 'ci', value: provider.id }));
}

function collect(found: Marker[]): RepoFacts {
  const values = (fact: keyof RepoFacts) => [
    ...new Set(found.filter((m) => m.fact === fact).map((m) => m.value)),
  ];
  return {
    languages: values('languages'),
    packageManagers: values('packageManagers'),
    testRunners: values('testRunners'),
    ci: values('ci'),
  };
}
