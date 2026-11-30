import type { ChangedLines, DependencyUpdateReader } from '@tolva/plugin';
import { centralUpstream } from './central.ts';
import { gradleUpdates } from './gradle-updates.ts';
import { pomUpdates } from './pom-updates.ts';

const pom = /(^|\/)pom\.xml$/;
const gradle = /(^|\/)(gradle\.lockfile|[^/]*\.versions\.toml|build\.gradle(\.kts)?)$/;

/**
 * Maven artifacts bumped in pom.xml blocks, Gradle lockfiles, version catalogs, and build scripts,
 * named `group:artifact` and compared from the poms and jars Maven Central (or Google's Maven
 * repository) publishes.
 */
export const mavenUpdates: DependencyUpdateReader = {
  ecosystem: 'maven',
  name: 'Maven Central',
  read: readUpdates,
  references: (name) => {
    const group = name.split(':')[0] ?? name;
    return [`import ${group}.`, `import static ${group}.`];
  },
  ignore: ['**/pom.xml', '**/*.gradle', '**/*.gradle.kts', '**/*.versions.toml'],
  upstream: centralUpstream,
};

function readUpdates(file: ChangedLines) {
  if (pom.test(file.path)) return pomUpdates(file);
  return gradle.test(file.path) ? gradleUpdates(file) : [];
}
