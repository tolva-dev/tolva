import type { ChangedLines, DependencyUpdateReader } from '@tolva/plugin';
import { msbuildUpdates } from './msbuild.ts';
import { nugetUpstream } from './nuget.ts';
import { packagesLockUpdates } from './packages-lock.ts';

const lockfile = /(^|\/)packages\.lock\.json$/;
const msbuild = /\.(csproj|fsproj|vbproj|props|targets)$/;

/**
 * NuGet packages resolved in packages.lock.json or pinned by `PackageReference` and central
 * `PackageVersion` elements, diffed from the `.nupkg` files nuget.org publishes.
 */
export const nugetUpdates: DependencyUpdateReader = {
  ecosystem: 'nuget',
  name: 'NuGet',
  read: readUpdates,
  references: (name) => [`using ${name};`, `using ${name}.`, `open ${name}`],
  ignore: ['**/*.csproj', '**/*.fsproj', '**/*.vbproj', '**/*.props', '**/packages.config'],
  upstream: nugetUpstream,
};

function readUpdates(file: ChangedLines) {
  if (lockfile.test(file.path)) return packagesLockUpdates(file);
  return msbuild.test(file.path) ? msbuildUpdates(file) : [];
}
