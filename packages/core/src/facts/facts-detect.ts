import type { RepoFacts } from './facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';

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
  { file: '.circleci/config.yml', fact: 'ci', value: 'circleci' },
];

export async function detectFacts(fs: FileSystem): Promise<RepoFacts> {
  const present = await Promise.all(
    markers.map(async (marker) => (await fs.read(marker.file)) !== undefined),
  );
  const found = markers.filter((_, index) => present[index]);
  const [workflows, tsconfigs, dotnet, dockerfiles] = await Promise.all([
    fs.glob('.github/workflows/*.{yml,yaml}'),
    fs.glob('**/tsconfig*.json'),
    fs.glob('**/*.{csproj,fsproj,sln}'),
    fs.glob('**/{Dockerfile,*.Dockerfile}'),
  ]);
  const ci =
    workflows.length > 0 ? [{ file: '', fact: 'ci', value: 'github-actions' } as Marker] : [];
  const typescript =
    tsconfigs.length > 0 ? [{ file: '', fact: 'languages', value: 'typescript' } as Marker] : [];
  const globbed: Marker[] = [
    ...(dotnet.length > 0
      ? [marker('languages', 'csharp'), marker('packageManagers', 'nuget')]
      : []),
    ...(dockerfiles.length > 0 ? [marker('packageManagers', 'docker')] : []),
  ];
  return collect([...found, ...ci, ...typescript, ...globbed]);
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
