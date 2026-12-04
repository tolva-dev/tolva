import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { jvmLinter, scalaLinter } from './linters.ts';

describe('jvm linter settings in build files', () => {
  it.each([
    [{ 'build.gradle.kts': 'plugins { id("com.diffplug.spotless") }' }, true],
    [{ 'pom.xml': '<artifactId>maven-checkstyle-plugin</artifactId>' }, true],
    [{ 'gradle/libs.versions.toml': 'detekt = { id = "io.gitlab.arturbosch.detekt" }' }, true],
    [{ 'build.gradle': '', '.editorconfig': '[*.kt]\nktlint_code_style = ktlint_official' }, true],
    [{ 'build.gradle.kts': 'plugins { kotlin("jvm") }' }, false],
  ])('%j → %s', async (files, expected) => {
    expect(await jvmLinter.inline?.(memoryFs(files))).toBe(expected);
  });

  it('reads WartRemover from the sbt build', async () => {
    const plugins = {
      'project/plugins.sbt': 'addSbtPlugin("org.wartremover" % "sbt-wartremover")',
    };
    expect(await scalaLinter.inline?.(memoryFs(plugins))).toBe(true);
    expect(await scalaLinter.inline?.(memoryFs({ 'build.sbt': '' }))).toBe(false);
  });
});
