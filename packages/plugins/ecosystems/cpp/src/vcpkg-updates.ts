import {
  blobUpdates,
  lineEntries,
  pairedUpdates,
  type ChangedLines,
  type DependencyUpdateReader,
} from '@tolva/plugin';
import { vcpkgUpstream } from './vcpkg.ts';

const baseline = /^\s*"(builtin-baseline)"\s*:\s*"([0-9a-f]{7,40})"/;

/**
 * The vcpkg registry baseline of a vcpkg.json manifest, as Dependabot moves it: compared by the
 * ports of the manifest whose version the baseline changes.
 */
export const vcpkgUpdates: DependencyUpdateReader = {
  ecosystem: 'vcpkg',
  name: 'vcpkg',
  read: (file) => (/(^|\/)vcpkg\.json$/.test(file.path) ? baselineUpdates(file) : []),
  references: () => ['find_package('],
  ignore: ['**/vcpkg.json', '**/vcpkg-configuration.json'],
  upstream: vcpkgUpstream,
};

function baselineUpdates(file: ChangedLines) {
  return (
    blobUpdates(file, 'vcpkg', (text) => lineEntries(text, baseline)) ??
    pairedUpdates(file, baseline, 'vcpkg')
  );
}
