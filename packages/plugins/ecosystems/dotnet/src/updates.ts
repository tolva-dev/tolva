import {
  keyedUpdates,
  keyLine,
  pairedUpdates,
  type ChangedLines,
  type DependencyUpdateReader,
} from '@tolva/plugin';
import { nugetUpstream } from './nuget.ts';

const lockfile = /(^|\/)packages\.lock\.json$/;
const msbuild = /\.(csproj|fsproj|vbproj|props|targets)$/;
const packageElement =
  /<Package(?:Reference|Version)\s+(?:Include|Update)="([^"$]+)"\s+Version="\[?(\d[^"\],]*)\]?"/i;
const lockedPackages = {
  key: keyLine(/^"(?!dependencies")([^"]+)": \{$/),
  version: /^"resolved": "([^"]+)",?$/,
};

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
  if (lockfile.test(file.path)) return keyedUpdates(file, 'nuget', lockedPackages);
  return msbuild.test(file.path) ? pairedUpdates(file, packageElement, 'nuget') : [];
}
