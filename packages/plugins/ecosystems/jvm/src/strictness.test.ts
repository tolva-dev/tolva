import { describe, expect, it } from 'vitest';
import { providerOutput } from '@tolva/plugin/testing';
import { jvmWarnings, sbtWarnings } from './strictness.ts';

const off = (path: string) => [
  { path, setting: 'warnings-as-errors', message: 'compiler warnings are not errors' },
];

describe('jvm warnings as errors', () => {
  it.each([
    [{ 'build.gradle.kts': 'plugins { java }' }, off('build.gradle.kts')],
    [{ 'pom.xml': '<project></project>' }, off('pom.xml')],
    [{ 'build.gradle': '', 'app/build.gradle': 'options.compilerArgs << "-Werror"' }, []],
    [{ 'build.gradle.kts': 'compilerOptions { allWarningsAsErrors = true }' }, []],
    [{ 'build.gradle.kts': '', 'buildSrc/k.gradle.kts': 'allWarningsAsErrors.set(true)' }, []],
    [{ 'pom.xml': '<failOnWarning>true</failOnWarning>' }, []],
    [{ 'pom.xml': '<parent><artifactId>corp</artifactId></parent>' }, []],
    [{}, []],
  ])('%j', async (files, expected) => {
    expect(await providerOutput(jvmWarnings, files)).toEqual(expected);
  });
});

describe('sbt warnings as errors', () => {
  it.each([
    [{ 'build.sbt': 'scalacOptions += "-deprecation"' }, off('build.sbt')],
    [{ 'build.sbt': 'scalacOptions += "-Xfatal-warnings"' }, []],
    [{ 'build.sbt': 'scalacOptions += "-Werror"' }, []],
    [
      { 'build.sbt': '', 'project/plugins.sbt': 'addSbtPlugin("org.typelevel" % "sbt-tpolecat")' },
      [],
    ],
    [{}, []],
  ])('%j', async (files, expected) => {
    expect(await providerOutput(sbtWarnings, files)).toEqual(expected);
  });
});
