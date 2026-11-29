import type { RepoFacts } from './facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { CiProvider } from '../contracts/plugin.ts';

interface Marker {
  file: string;
  fact: keyof RepoFacts;
  value: string;
}

const markers: Marker[] = [
  { file: 'package.json', fact: 'languages', value: 'javascript' },
  { file: 'tsconfig.json', fact: 'languages', value: 'typescript' },
  { file: 'Gemfile', fact: 'languages', value: 'ruby' },
  { file: 'Cargo.toml', fact: 'languages', value: 'rust' },
  { file: 'go.mod', fact: 'languages', value: 'go' },
  { file: 'pyproject.toml', fact: 'languages', value: 'python' },
  { file: 'build.gradle.kts', fact: 'languages', value: 'kotlin' },
  { file: 'build.gradle', fact: 'languages', value: 'jvm' },
  { file: 'pom.xml', fact: 'languages', value: 'jvm' },
  { file: 'composer.json', fact: 'languages', value: 'php' },
  { file: 'requirements.txt', fact: 'languages', value: 'python' },
  { file: 'go.mod', fact: 'packageManagers', value: 'gomod' },
  { file: 'pom.xml', fact: 'packageManagers', value: 'maven' },
  { file: 'composer.json', fact: 'packageManagers', value: 'composer' },
  { file: 'requirements.txt', fact: 'packageManagers', value: 'pip' },
  { file: 'poetry.lock', fact: 'packageManagers', value: 'poetry' },
  { file: 'uv.lock', fact: 'packageManagers', value: 'uv' },
  { file: 'pnpm-lock.yaml', fact: 'packageManagers', value: 'pnpm' },
  { file: 'package-lock.json', fact: 'packageManagers', value: 'npm' },
  { file: 'yarn.lock', fact: 'packageManagers', value: 'yarn' },
  { file: 'Gemfile.lock', fact: 'packageManagers', value: 'bundler' },
  { file: 'Cargo.lock', fact: 'packageManagers', value: 'cargo' },
  { file: 'gradlew', fact: 'packageManagers', value: 'gradle' },
  { file: 'vitest.config.ts', fact: 'testRunners', value: 'vitest' },
  { file: '.rspec', fact: 'testRunners', value: 'rspec' },
];

/** Facts from marker files; `ci` lists the providers that detect themselves, in the order given. */
export async function detectFacts(
  fs: FileSystem,
  ci: readonly Pick<CiProvider, 'id' | 'detect'>[] = [],
): Promise<RepoFacts> {
  const present = await Promise.all(
    markers.map(async (marker) => (await fs.read(marker.file)) !== undefined),
  );
  const found = markers.filter((_, index) => present[index]);
  const [providers, tsconfigs, dotnet, dockerfiles] = await Promise.all([
    detectedCi(fs, ci),
    fs.glob('**/tsconfig*.json'),
    fs.glob('**/*.{csproj,fsproj,sln}'),
    fs.glob('**/{Dockerfile,*.Dockerfile}'),
  ]);
  const typescript =
    tsconfigs.length > 0 ? [{ file: '', fact: 'languages', value: 'typescript' } as Marker] : [];
  const globbed: Marker[] = [
    ...(dotnet.length > 0
      ? [marker('languages', 'csharp'), marker('packageManagers', 'nuget')]
      : []),
    ...(dockerfiles.length > 0 ? [marker('packageManagers', 'docker')] : []),
  ];
  return collect([...found, ...providers, ...typescript, ...globbed]);
}

async function detectedCi(
  fs: FileSystem,
  ci: readonly Pick<CiProvider, 'id' | 'detect'>[],
): Promise<Marker[]> {
  const detected = await Promise.all(ci.map((provider) => provider.detect(fs)));
  return ci.filter((_, index) => detected[index]).map((provider) => marker('ci', provider.id));
}

function marker(fact: keyof RepoFacts, value: string): Marker {
  return { file: '', fact, value };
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
