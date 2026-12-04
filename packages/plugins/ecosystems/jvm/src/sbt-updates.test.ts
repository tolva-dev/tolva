import { recordedTools } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { sbtEntries } from './sbt-entries.ts';
import { circeBuild, circePlugins } from './sbt.fixtures.ts';
import { sbtUpdates } from './sbt-updates.ts';

const central = 'https://repo1.maven.org/maven2/org/typelevel';
const pom = (artifact: string, version: string) =>
  `${central}/${artifact}/${version}/${artifact}-${version}.pom`;
const pomXml = (version: string) =>
  new TextEncoder().encode(
    `<project><artifactId>cats-core_2.13</artifactId><version>${version}</version></project>\n`,
  );

describe('sbtEntries', () => {
  it('reads inline and val versions, cross-built names, and plugins', () => {
    expect(sbtEntries(circeBuild)).toEqual([
      ['io.circe::circe-generic-extras', '0.14.3'],
      ['io.circe::circe-optics', '0.15.0'],
      ['org.typelevel::cats-core', '2.13.0'],
      ['org.typelevel::jawn-parser', '1.8.0'],
    ]);
    expect(sbtEntries(circePlugins)).toEqual([
      ['org.scala-js:sbt-scalajs_2.12_1.0', '1.22.0'],
      ['com.github.sbt:sbt-jmh_2.12_1.0', '0.4.9'],
    ]);
  });
});

describe('sbtUpdates.read', () => {
  it('reads a val bump from the whole build files', () => {
    const head = circeBuild.replace('val catsVersion = "2.13.0"', 'val catsVersion = "2.14.0"');
    const file = { path: 'build.sbt', added: [], removed: [], base: circeBuild, head };
    expect(sbtUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['org.typelevel::cats-core', '2.13.0', '2.14.0'],
    ]);
    expect(sbtUpdates.read({ ...file, path: 'build.gradle' })).toEqual([]);
  });

  it('reads inline versions from the hunks when the files are not read', () => {
    const file = {
      path: 'project/plugins.sbt',
      removed: ['addSbtPlugin("org.scoverage" % "sbt-scoverage" % "2.4.3")'],
      added: ['addSbtPlugin("org.scoverage" % "sbt-scoverage" % "2.4.4")'],
    };
    expect(sbtUpdates.read(file).map(({ name, to }) => [name, to])).toEqual([
      ['org.scoverage:sbt-scoverage_2.12_1.0', '2.4.4'],
    ]);
  });
});

describe('sbtUpdates.upstream', () => {
  const update = {
    ecosystem: 'sbt',
    name: 'org.typelevel::cats-core',
    from: '2.13.0',
    to: '2.14.0',
    path: 'build.sbt',
  };

  it('compares the first Scala binary version Maven Central publishes', async () => {
    const tools = recordedTools({
      [pom('cats-core_2.13', '2.13.0')]: pomXml('2.13.0'),
      [pom('cats-core_2.13', '2.14.0')]: pomXml('2.14.0'),
    });
    const facts = await sbtUpdates.upstream(update, tools);
    expect(facts.notes[0]).toBe('compared as org.typelevel:cats-core_2.13');
    expect(facts.diff).toContain(
      '-<project><artifactId>cats-core_2.13</artifactId><version>2.13.0',
    );
  });

  it('says which binary versions it tried when none has the version', async () => {
    const facts = await sbtUpdates.upstream(update, recordedTools({}));
    expect(facts.diff).toBe('Maven Central lookup failed: no 2.14.0 for _3, _2.13, _2.12');
  });
});
