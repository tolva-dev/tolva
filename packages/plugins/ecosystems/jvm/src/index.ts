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
import { sbtRecipe } from './sbt.ts';
import { sbtUpdates } from './sbt-updates.ts';
import { mavenUpdates } from './updates.ts';
import { packageSources } from './api-entries.ts';
import { jvmLinter, scalaLinter } from './linters.ts';
import { typesRules } from './strictness.ts';
import { jvmWorkspace } from './workspace.ts';

/**
 * Java, Kotlin, and Scala on the JVM, built with Maven, Gradle, or sbt, with their linters and
 * compiler settings.
 */
export const jvm: Ecosystem = {
  id: 'jvm',
  apiEntries: packageSources,
  workspacePackages: jvmWorkspace,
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
    { file: 'build.sbt', fact: 'packageManagers', value: 'sbt' },
  ],
  runtimes: [java],
  lockfiles: [gradleLockfile, sbtLockfile],
  linters: [jvmLinter, scalaLinter],
  updateEcosystems: { gradle: 'gradle', maven: 'maven' },
  testFiles: [/Test\.(kt|java)$/],
  ciRecipes: [gradleRecipe, mavenRecipe, sbtRecipe],
  dependencyUpdates: [mavenUpdates, sbtUpdates],
  coverage: [gradleCoverageCommand, mavenWrapperCoverageCommand, mavenCoverageCommand],
  moduleRules: [typesRules],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-jvm',
  ecosystems: [jvm],
  reports: [jacocoXml],
};

export default plugin;
