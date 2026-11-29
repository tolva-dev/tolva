import type { RepoFacts } from './facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { CiProvider, Ecosystem, Marker } from '../contracts/plugin.ts';

/** What reports facts: the ecosystems' markers and the CI providers that detect themselves. */
export interface FactSources {
  ecosystems?: readonly Pick<Ecosystem, 'markers'>[];
  ci?: readonly Pick<CiProvider, 'id' | 'detect'>[];
}

/** Markers no ecosystem owns yet: container images. */
const sharedMarkers: Marker[] = [
  { glob: '**/{Dockerfile,*.Dockerfile}', fact: 'packageManagers', value: 'docker' },
];

/** Facts from the ecosystems' markers in load order, then shared markers and detected CI providers. */
export async function detectFacts(
  fs: FileSystem,
  { ecosystems = [], ci = [] }: FactSources = {},
): Promise<RepoFacts> {
  const markers = [...ecosystems.flatMap((ecosystem) => ecosystem.markers ?? []), ...sharedMarkers];
  const [present, providers] = await Promise.all([
    Promise.all(markers.map((marker) => isPresent(fs, marker))),
    detectedCi(fs, ci),
  ]);
  return collect([...markers.filter((_, index) => present[index]), ...providers]);
}

async function isPresent(fs: FileSystem, marker: Marker): Promise<boolean> {
  if ('glob' in marker) return (await fs.glob(marker.glob)).length > 0;
  return (await fs.read(marker.file)) !== undefined;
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
