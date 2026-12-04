import type { FileSystem, LinterSpec } from '@tolva/plugin';
import { jvmBuildTexts, sbtBuildTexts } from './build-files.ts';

const jvmPlugins =
  /\b(?:spotless|checkstyle|pmd|spotbugs|detekt|ktlint|kotlinter|ktfmt|errorprone|error_prone)\b/i;

/**
 * Java and Kotlin linters: their configuration files, or a Gradle or Maven plugin that runs one
 * (Spotless, Checkstyle, PMD, SpotBugs, detekt, ktlint, ktfmt, Error Prone), or ktlint settings
 * in .editorconfig.
 */
export const jvmLinter: LinterSpec = {
  language: 'jvm',
  covers: ['kotlin'],
  configs: ['checkstyle*.xml', 'pmd*.xml', 'spotbugs*.xml', 'detekt*.yml', 'detekt*.yaml'],
  inline: async (fs) =>
    (await jvmBuildTexts(fs)).some((text) => jvmPlugins.test(text)) || (await ktlintIn(fs)),
};

/** scalafmt, scalafix, and Scalastyle configuration, or WartRemover in the sbt build. */
export const scalaLinter: LinterSpec = {
  language: 'scala',
  configs: ['.scalafmt.conf', '.scalafix.conf', 'scalastyle-config.xml', 'scalastyle_config.xml'],
  inline: async (fs) => (await sbtBuildTexts(fs)).some((text) => /wartremover/i.test(text)),
};

async function ktlintIn(fs: FileSystem): Promise<boolean> {
  return ((await fs.read('.editorconfig')) ?? '').includes('ktlint_');
}
