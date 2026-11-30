import type { Ecosystem, Plugin } from '@tolva/plugin';
import { gradleRecipe } from './gradle.ts';
import { mavenRecipe } from './maven.ts';
import { java } from './runtime.ts';
import { mavenUpdates } from './updates.ts';

/** Java and Kotlin on the JVM, built with Maven or Gradle. */
export const jvm: Ecosystem = {
  id: 'jvm',
  markers: [
    { file: 'build.gradle.kts', fact: 'languages', value: 'kotlin' },
    { file: 'build.gradle', fact: 'languages', value: 'jvm' },
    { file: 'pom.xml', fact: 'languages', value: 'jvm' },
    { file: 'pom.xml', fact: 'packageManagers', value: 'maven' },
    { file: 'gradlew', fact: 'packageManagers', value: 'gradle' },
  ],
  runtimes: [java],
  updateEcosystems: { gradle: 'gradle', maven: 'maven' },
  testFiles: [/Test\.(kt|java)$/],
  ciRecipes: [gradleRecipe, mavenRecipe],
  dependencyUpdates: [mavenUpdates],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-jvm', ecosystems: [jvm] };

export default plugin;
