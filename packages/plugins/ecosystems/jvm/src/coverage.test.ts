import { matchesGlob } from 'node:path';
import type { CoverageCommand, FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import {
  gradleCoverageCommand,
  mavenCoverageCommand,
  mavenWrapperCoverageCommand,
} from './coverage.ts';

const facts = (...packageManagers: string[]): RepoFacts => ({
  languages: ['jvm'],
  packageManagers,
  testRunners: [],
  ci: [],
});

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

const jacocoPom = { 'pom.xml': '<artifactId>jacoco-maven-plugin</artifactId>' };

describe('jvm coverage commands', () => {
  it.each<[string, CoverageCommand, RepoFacts, Record<string, string>, boolean]>([
    [
      'Gradle with jacoco',
      gradleCoverageCommand,
      facts('gradle'),
      { 'app/build.gradle.kts': 'plugins { jacoco }' },
      true,
    ],
    [
      'Gradle without jacoco',
      gradleCoverageCommand,
      facts('gradle'),
      { 'build.gradle': '' },
      false,
    ],
    ['Maven with jacoco', mavenCoverageCommand, facts('maven'), jacocoPom, true],
    [
      'Maven with jacoco and a wrapper',
      mavenCoverageCommand,
      facts('maven'),
      { ...jacocoPom, mvnw: '' },
      false,
    ],
    [
      'the wrapper with jacoco',
      mavenWrapperCoverageCommand,
      facts('maven'),
      { ...jacocoPom, mvnw: '' },
      true,
    ],
    [
      'the wrapper without jacoco',
      mavenWrapperCoverageCommand,
      facts('maven'),
      { 'pom.xml': '', mvnw: '' },
      false,
    ],
  ])('%s', async (_, command, repoFacts, files, applies) => {
    expect(await command.applies(repoFacts, memoryFs(files))).toBe(applies);
  });

  it('runs the JaCoCo report with an init script that writes XML into the directory', () => {
    expect(gradleCoverageCommand.commands('/tmp/out', facts('gradle'))).toEqual([
      {
        command: './gradlew',
        args: ['test', 'jacocoTestReport', '--init-script', '/tmp/out/tolva-jacoco.gradle'],
      },
    ]);
    const script = gradleCoverageCommand.files?.('/tmp/out')['tolva-jacoco.gradle'] ?? '';
    expect(script).toContain('reports.xml.required.set(true)');
    expect(script).toContain(
      `reports.xml.outputLocation.set(new File("/tmp/out", "\${project.path.replace(':', '_')}-\${name}.xml"))`,
    );
  });

  it('runs the Maven report goal and reads the reports from each module', () => {
    expect(mavenWrapperCoverageCommand.commands('/tmp/out', facts('maven'))).toEqual([
      {
        command: './mvnw',
        args: ['--batch-mode', 'test', 'org.jacoco:jacoco-maven-plugin:report'],
      },
    ]);
    expect(mavenCoverageCommand.reports).toEqual(['**/target/site/jacoco/jacoco.xml']);
  });
});
