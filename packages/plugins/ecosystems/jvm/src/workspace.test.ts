import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { jvmWorkspace } from './workspace.ts';

const pom = (artifact: string, dependencies: string[] = []) =>
  [
    '<project>',
    '  <parent><artifactId>parent</artifactId></parent>',
    `  <artifactId>${artifact}</artifactId>`,
    '  <dependencies>',
    ...dependencies.map((id) => `    <dependency><artifactId>${id}</artifactId></dependency>`),
    '  </dependencies>',
    '  <build><plugins><plugin><artifactId>surefire</artifactId></plugin></plugins></build>',
    '</project>',
  ].join('\n');

describe('jvmWorkspace', () => {
  it('reads Gradle subprojects with their project dependencies', async () => {
    const fs = memoryFs({
      'settings.gradle.kts':
        'rootProject.name = "x"\ninclude(":core", ":libs:util")\ninclude("app")\n',
      'core/build.gradle.kts': 'dependencies { implementation(project(":libs:util")) }',
      'libs/util/build.gradle.kts': '',
      'app/build.gradle': "dependencies { implementation project(path: ':core') }",
    });
    expect(await jvmWorkspace(fs)).toEqual([
      { name: ':app', path: 'app', dependsOn: [':core'] },
      { name: ':core', path: 'core', dependsOn: [':libs:util'] },
      { name: ':libs:util', path: 'libs/util', dependsOn: [] },
    ]);
  });

  it('reads Groovy includes and skips projects without a build file', async () => {
    const fs = memoryFs({
      'settings.gradle': "include ':a', ':b'\n",
      'a/build.gradle': '',
    });
    expect(await jvmWorkspace(fs)).toEqual([{ name: ':a', path: 'a', dependsOn: [] }]);
  });

  it('reads Maven modules named by their own artifact id', async () => {
    const fs = memoryFs({
      'pom.xml':
        '<project><modules><module>core</module><module>web/</module><module>gone</module></modules></project>',
      'core/pom.xml': `<!-- <artifactId>old</artifactId> -->${pom('x-core', ['guava'])}`,
      'web/pom.xml': pom('x-web', ['x-core', 'junit']),
    });
    expect(await jvmWorkspace(fs)).toEqual([
      { name: 'x-core', path: 'core', dependsOn: ['guava'] },
      { name: 'x-web', path: 'web', dependsOn: ['junit', 'x-core'] },
    ]);
  });

  it.each([
    { files: {} },
    { files: { 'pom.xml': '<project><modules>' } },
    { files: { 'settings.gradle': 'include(' } },
  ])('finds nothing in $files', async ({ files }) => {
    expect(await jvmWorkspace(memoryFs(files))).toEqual([]);
  });
});
