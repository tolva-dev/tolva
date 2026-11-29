import type { RepoFacts } from './facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { Ecosystem, Marker } from '../contracts/plugin.ts';

/** Markers no ecosystem owns yet: CI services and container images. */
const sharedMarkers: Marker[] = [
  { file: '.circleci/config.yml', fact: 'ci', value: 'circleci' },
  { glob: '.github/workflows/*.{yml,yaml}', fact: 'ci', value: 'github-actions' },
  { glob: '**/{Dockerfile,*.Dockerfile}', fact: 'packageManagers', value: 'docker' },
];

/** The facts whose markers are present: the ecosystems' markers in load order, then shared ones. */
export async function detectFacts(
  fs: FileSystem,
  ecosystems: readonly Ecosystem[],
): Promise<RepoFacts> {
  const markers = [...ecosystems.flatMap((ecosystem) => ecosystem.markers ?? []), ...sharedMarkers];
  const present = await Promise.all(markers.map((marker) => isPresent(fs, marker)));
  return collect(markers.filter((_, index) => present[index]));
}

async function isPresent(fs: FileSystem, marker: Marker): Promise<boolean> {
  if ('glob' in marker) return (await fs.glob(marker.glob)).length > 0;
  return (await fs.read(marker.file)) !== undefined;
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
