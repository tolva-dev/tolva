import { cLikeComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import {
  gradleCoverageCommand,
  mavenCoverageCommand,
  mavenWrapperCoverageCommand,
} from './coverage.ts';
import { gradleRecipe } from './gradle.ts';
import { gradleLockfile } from './gradle-lockfile.ts';
import { jacocoXml } from './jacoco.ts';
import { mavenRecipe } from './maven.ts';
import { sbtLockfile } from './sbt-lockfile.ts';
import { java } from './runtime.ts';
import { mavenUpdates } from './updates.ts';
import { packageSources } from './api-entries.ts';
import { jvmLinter, scalaLinter } from './linters.ts';
import { typesRules } from './strictness.ts';

/**
 * Java and Kotlin on the JVM, built with Maven or Gradle; Scala with sbt is detected, and its
 * linters and compiler settings are read.
 */
export const jvm: Ecosystem = {
  id: 'jvm',
  apiEntries: packageSources,
  commentMarkers: [
    { ...cLikeComments, extensions: ['java', 'kt', 'kts', 'scala', 'groovy', 'gradle'] },
  ],
  sourceExtensions: ['kt', 'java', 'scala'],
  markers: [
    { file: 'build.gradle.kts', fact: 'languages', value: 'kotlin' },
    { file: 'build.gradle', fact: 'languages', value: 'jvm' },
    { file: 'pom.xml', fact: 'languages', value: 'jvm' },
    { file: 'build.sbt', fact: 'languages', value: 'scala' },
    { file: 'pom.xml', fact: 'packageManagers', value: 'maven' },
    { file: 'gradlew', fact: 'packageManagers', value: 'gradle' },
  ],
  runtimes: [java],
  lockfiles: [gradleLockfile, sbtLockfile],
  linters: [jvmLinter, scalaLinter],
  updateEcosystems: { gradle: 'gradle', maven: 'maven' },
  testFiles: [/Test\.(kt|java)$/],
  ciRecipes: [gradleRecipe, mavenRecipe],
  dependencyUpdates: [mavenUpdates],
  coverage: [gradleCoverageCommand, mavenWrapperCoverageCommand, mavenCoverageCommand],
  moduleRules: [typesRules],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-jvm',
  ecosystems: [jvm],
  reports: [jacocoXml],
};

export default plugin;
