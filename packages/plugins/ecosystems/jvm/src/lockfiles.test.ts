import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { gradleLockfile } from './gradle-lockfile.ts';
import { sbtLockfile } from './sbt-lockfile.ts';

const buildScript = (locking: string) =>
  [
    'plugins { java }',
    locking,
    'dependencies {',
    '    implementation("com.google.guava:guava:33.0.0-jre")',
    "    testImplementation 'org.junit.jupiter:junit-jupiter'",
    '    implementation(libs.okhttp)',
    '}',
  ].join('\n');

const gradleLock = [
  '# This is a Gradle generated file for dependency locking.',
  'com.google.guava:guava:33.0.0-jre=compileClasspath,runtimeClasspath',
  'com.google.guava:guava:32.0.0-jre=testCompileClasspath',
  'empty=annotationProcessor',
].join('\n');

const sbtLock = JSON.stringify({
  lockVersion: 1,
  dependencies: [
    {
      org: 'org.typelevel',
      name: 'cats-core_2.13',
      version: '2.10.0',
      configurations: ['compile'],
    },
    { org: 'com.typesafe', name: 'config', version: '1.4.3', configurations: ['compile', 'test'] },
  ],
});

const buildSbt = [
  'libraryDependencies ++= Seq(',
  '  "org.typelevel" %% "cats-core" % "2.10.0",',
  '  "com.typesafe" % "config" % "1.4.3",',
  '  "org.scalameta" %% "munit" % "1.0.0" % Test',
  ')',
].join('\n');

describe('gradle.lockfile', () => {
  it('reads each coordinate with the configurations it is locked for', () => {
    expect(gradleLockfile.parse?.(gradleLock)).toEqual([
      {
        name: 'com.google.guava:guava',
        version: '33.0.0-jre',
        environment: 'compileClasspath,runtimeClasspath',
      },
      {
        name: 'com.google.guava:guava',
        version: '32.0.0-jre',
        environment: 'testCompileClasspath',
      },
    ]);
  });

  it('expects a lockfile where the root build locks every configuration', async () => {
    const locking = 'dependencyLocking { lockAllConfigurations() }';
    const fs = (script: string) => memoryFs({ 'build.gradle.kts': script });
    expect(await gradleLockfile.expected?.(fs(buildScript(locking)))).toEqual(['gradle.lockfile']);
    expect(await gradleLockfile.expected?.(fs(buildScript('')))).toEqual([]);
  });

  it('names declared coordinates the lockfile does not lock', async () => {
    const fs = memoryFs({
      'build.gradle': buildScript('dependencyLocking { lockAllConfigurations() }'),
    });
    expect(await gradleLockfile.unlocked?.(gradleLock, fs)).toEqual([
      'org.junit.jupiter:junit-jupiter',
    ]);
  });
});

describe('build.sbt.lock', () => {
  it('reads each dependency as org:name with its configurations', () => {
    expect(sbtLockfile.parse?.(sbtLock)).toEqual([
      { name: 'org.typelevel:cats-core_2.13', version: '2.10.0', environment: 'compile' },
      { name: 'com.typesafe:config', version: '1.4.3', environment: 'compile,test' },
    ]);
  });

  it('expects a lockfile where the build adds sbt-dependency-lock', async () => {
    const plugin = 'addSbtPlugin("software.purpledragon" % "sbt-dependency-lock" % "1.5.1")';
    expect(await sbtLockfile.expected?.(memoryFs({ 'project/plugins.sbt': plugin }))).toEqual([
      'build.sbt.lock',
    ]);
    expect(await sbtLockfile.expected?.(memoryFs({ 'build.sbt': buildSbt }))).toEqual([]);
  });

  it('names declared modules the lockfile does not lock, cross-built ones by prefix', async () => {
    const fs = memoryFs({ 'build.sbt': buildSbt });
    expect(await sbtLockfile.unlocked?.(sbtLock, fs)).toEqual(['org.scalameta:munit']);
  });
});
