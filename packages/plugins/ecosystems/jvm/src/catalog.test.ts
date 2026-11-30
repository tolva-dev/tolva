import { describe, expect, it } from 'vitest';
import { catalogEntries } from './catalog.ts';
import { gradleUpdates } from './gradle-updates.ts';

const catalog = (kotlin: string, okhttp: string) => `# comment
[versions]
kotlin = "${kotlin}"
okhttp = { strictly = "${okhttp}" }

[libraries]
kotlin-stdlib = { module = "org.jetbrains.kotlin:kotlin-stdlib", version.ref = "kotlin" }
kotlin-reflect = { group = "org.jetbrains.kotlin", name = "kotlin-reflect", version.ref = "kotlin" }
okhttp = { module = "com.squareup.okhttp3:okhttp", version.ref = "okhttp" }
guava = "com.google.guava:guava:33.3.1-jre"
junit-bom = { module = "org.junit:junit-bom", version = "5.11.3" }
unversioned = { module = "org.example:bom-managed" }

[plugins]
kotlin-jvm = { id = "org.jetbrains.kotlin.jvm", version.ref = "kotlin" }
`;
const read = (path: string, base: string, head: string) =>
  gradleUpdates({ path, added: [], removed: [], base, head }).map(({ name, from, to }) => [
    name,
    from,
    to,
  ]);

describe('catalogEntries', () => {
  it('reads libraries with literal and referenced versions, skipping plugins', () => {
    expect(catalogEntries(catalog('2.0.21', '4.12.0'))).toEqual([
      ['org.jetbrains.kotlin:kotlin-stdlib', '2.0.21'],
      ['org.jetbrains.kotlin:kotlin-reflect', '2.0.21'],
      ['com.squareup.okhttp3:okhttp', '4.12.0'],
      ['com.google.guava:guava', '33.3.1-jre'],
      ['org.junit:junit-bom', '5.11.3'],
    ]);
  });
});

describe('gradleUpdates with whole files', () => {
  it('reads a [versions] bump as an update of every library that refers to it', () => {
    const before = catalog('2.0.21', '4.12.0');
    expect(read('gradle/libs.versions.toml', before, catalog('2.1.0', '4.12.0'))).toEqual([
      ['org.jetbrains.kotlin:kotlin-stdlib', '2.0.21', '2.1.0'],
      ['org.jetbrains.kotlin:kotlin-reflect', '2.0.21', '2.1.0'],
    ]);
  });

  it('compares gradle.lockfile entries', () => {
    const lock = (slf4j: string) =>
      `# Gradle lockfile\ncom.google.guava:guava:33.3.1-jre=runtimeClasspath\norg.slf4j:slf4j-api:${slf4j}=compileClasspath,runtimeClasspath\nempty=\n`;
    expect(read('app/gradle.lockfile', lock('2.0.16'), lock('2.0.17'))).toEqual([
      ['org.slf4j:slf4j-api', '2.0.16', '2.0.17'],
    ]);
  });
});
