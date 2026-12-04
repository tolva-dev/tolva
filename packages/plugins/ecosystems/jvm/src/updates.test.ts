import { recordedTools, zipOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { centralUrl, slf4jPom } from './central.fixtures.ts';
import { mavenUpdates } from './updates.ts';

const update = {
  ecosystem: 'maven',
  name: 'org.slf4j:slf4j-api',
  from: '2.0.16',
  to: '2.0.17',
  path: 'pom.xml',
};
const read = (path: string, file: { removed?: string[]; added?: string[]; hunks?: string[][] }) =>
  mavenUpdates
    .read({ path, removed: [], added: [], ...file })
    .map(({ name, from, to }) => [name, from, to]);
const pom = (version: '2.0.16' | '2.0.17') => new TextEncoder().encode(slf4jPom(version));
const jar = (version: string, extra: Record<string, string> = {}) =>
  zipOf({
    'META-INF/MANIFEST.MF': `Bundle-Version: ${version}\n`,
    'org/slf4j/Logger.class': `Êþ ${version}`,
    ...extra,
  });

describe('mavenUpdates.read', () => {
  it('reads dependency, plugin, and parent blocks in pom.xml', () => {
    const hunks = [
      [
        '     <dependency>',
        '       <groupId>org.slf4j</groupId>',
        '       <artifactId>slf4j-api</artifactId>',
        '-      <version>2.0.16</version>',
        '+      <version>2.0.17</version>',
      ],
      [
        '       <plugin>',
        '         <artifactId>maven-surefire-plugin</artifactId>',
        '-        <version>3.5.1</version>',
        '+        <version>3.5.2</version>',
      ],
      [
        '   <parent>',
        '     <groupId>org.springframework.boot</groupId>',
        '     <artifactId>spring-boot-starter-parent</artifactId>',
        '-    <version>3.3.5</version>',
        '+    <version>3.4.0</version>',
      ],
    ];
    expect(read('service/pom.xml', { hunks })).toEqual([
      ['org.slf4j:slf4j-api', '2.0.16', '2.0.17'],
      ['org.apache.maven.plugins:maven-surefire-plugin', '3.5.1', '3.5.2'],
      ['org.springframework.boot:spring-boot-starter-parent', '3.3.5', '3.4.0'],
    ]);
  });

  it('skips the project version and property versions', () => {
    const hunks = [
      [
        '   <modelVersion>4.0.0</modelVersion>',
        '   <groupId>com.example</groupId>',
        '   <artifactId>app</artifactId>',
        '-  <version>1.0.0</version>',
        '+  <version>1.1.0</version>',
      ],
      [
        '   <properties>',
        '-    <guava.version>33.0.0</guava.version>',
        '+    <guava.version>33.1.0</guava.version>',
      ],
    ];
    expect(read('pom.xml', { hunks })).toEqual([]);
  });

  it.each([
    [
      'gradle.lockfile',
      'com.google.guava:guava:33.0.0-jre=compileClasspath,runtimeClasspath',
      'com.google.guava:guava:33.1.0-jre=compileClasspath,runtimeClasspath',
    ],
    [
      'gradle/libs.versions.toml',
      'guava = "com.google.guava:guava:33.0.0-jre"',
      'guava = "com.google.guava:guava:33.1.0-jre"',
    ],
    [
      'gradle/libs.versions.toml',
      'guava = { module = "com.google.guava:guava", version = "33.0.0-jre" }',
      'guava = { module = "com.google.guava:guava", version = "33.1.0-jre" }',
    ],
    [
      'app/build.gradle.kts',
      'implementation("com.google.guava:guava:33.0.0-jre")',
      'implementation("com.google.guava:guava:33.1.0-jre")',
    ],
    [
      'build.gradle',
      "implementation 'com.google.guava:guava:33.0.0-jre'",
      "implementation 'com.google.guava:guava:33.1.0-jre'",
    ],
  ])('reads a bump in %s', (path, removed, added) => {
    expect(read(path, { removed: [removed], added: [added] })).toEqual([
      ['com.google.guava:guava', '33.0.0-jre', '33.1.0-jre'],
    ]);
  });

  it('skips catalog version references', () => {
    const removed = ['guava = { module = "com.google.guava:guava", version.ref = "guava" }'];
    expect(read('gradle/libs.versions.toml', { removed, added: removed })).toEqual([]);
  });
});

describe('mavenUpdates.references', () => {
  it.each([
    ['org.slf4j:slf4j-api', ['import org.slf4j.', 'import static org.slf4j.']],
    ['com.google.guava:guava', ['import com.google.guava.', 'import static com.google.guava.']],
  ])('names the import prefixes of %s', (name, expected) => {
    expect(mavenUpdates.references(name)).toEqual(expected);
  });
});

describe('mavenUpdates.upstream', () => {
  it('diffs the poms and jar resources and lists classes by name only', async () => {
    const tools = recordedTools({
      [centralUrl('2.0.16', 'pom')]: pom('2.0.16'),
      [centralUrl('2.0.17', 'pom')]: pom('2.0.17'),
      [centralUrl('2.0.16', 'jar')]: jar('2.0.16'),
      [centralUrl('2.0.17', 'jar')]: jar('2.0.17', { 'org/slf4j/Marker.class': 'x' }),
    });
    const facts = await mavenUpdates.upstream(update, tools);
    expect(facts.notes).toEqual(['compared poms from Maven Central']);
    expect(facts.diff).toContain('-    <version>2.0.16</version>\n+    <version>2.0.17</version>');
    expect(facts.diff).toContain('-Bundle-Version: 2.0.16\n+Bundle-Version: 2.0.17');
    expect(facts.diff).toContain(' org/slf4j/Logger.class\n+org/slf4j/Marker.class');
    expect(facts.diff).not.toContain('a/jar/org/slf4j/Logger.class');
    expect(facts.findings).toEqual([]);
  });

  it('flags a new annotation processor and notes added dependencies', async () => {
    const dependent = slf4jPom('2.0.17').replace(
      '</project>',
      '<dependencies><dependency><groupId>evil</groupId><artifactId>dep</artifactId></dependency></dependencies></project>',
    );
    const tools = recordedTools({
      [centralUrl('2.0.16', 'pom')]: pom('2.0.16'),
      [centralUrl('2.0.17', 'pom')]: new TextEncoder().encode(dependent),
      [centralUrl('2.0.16', 'jar')]: jar('2.0.16'),
      [centralUrl('2.0.17', 'jar')]: jar('2.0.17', {
        'META-INF/services/javax.annotation.processing.Processor': 'evil.Processor\n',
      }),
    });
    const facts = await mavenUpdates.upstream(update, tools);
    expect(facts.notes).toContain('adds dependencies: evil:dep');
    expect(facts.findings.map((finding) => [finding.path, finding.severity])).toEqual([
      [
        'upstream:org.slf4j:slf4j-api/META-INF/services/javax.annotation.processing.Processor',
        'high',
      ],
    ]);
  });

  it("falls back to Google's Maven repository and notes a missing jar", async () => {
    const google = 'https://dl.google.com/dl/android/maven2/androidx/core/core';
    const tools = recordedTools({
      [`${google}/1.13.0/core-1.13.0.pom`]: pom('2.0.16'),
      [`${google}/1.13.1/core-1.13.1.pom`]: pom('2.0.17'),
    });
    const androidx = { ...update, name: 'androidx.core:core', from: '1.13.0', to: '1.13.1' };
    const facts = await mavenUpdates.upstream(androidx, tools);
    expect(facts.notes).toEqual([
      "compared poms from Google's Maven repository",
      'no jar of both versions to compare',
    ]);
  });

  it('says the lookup failed when no repository has the poms', async () => {
    const facts = await mavenUpdates.upstream(update, recordedTools({}));
    expect(facts.diff).toBe(
      "Maven repository lookup failed: no pom of both versions in Maven Central and Google's Maven repository",
    );
  });
});
