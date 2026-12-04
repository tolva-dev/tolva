import type { FileSystem, ModuleRules, Provider, StrictSetting } from '@tolva/plugin';
import { jvmBuildTexts, sbtBuildTexts } from './build-files.ts';

const jvmWarningsAsErrors = new RegExp(
  [
    String.raw`-Werror\b`,
    String.raw`allWarningsAsErrors\s*(?:=|\.set\(|\()\s*true`,
    String.raw`<failOnWarning>\s*true`,
    String.raw`<allWarningsAsErrors>\s*true`,
  ].join('|'),
);
const scalaWarningsAsErrors = /-Xfatal-warnings|-Werror\b|sbt-tpolecat/;
const roots = [
  'build.gradle.kts',
  'build.gradle',
  'pom.xml',
  'settings.gradle.kts',
  'settings.gradle',
];
const offMessage = 'compiler warnings are not errors';

/**
 * javac's `-Werror` or Maven's `failOnWarning`, Kotlin's `allWarningsAsErrors` or `-Werror`, set in
 * any Maven or Gradle build file; unknown when the root pom inherits from a parent pom.
 */
export const jvmWarnings: Provider<StrictSetting[]> = {
  id: 'jvm-warnings',
  appliesTo: (facts) => ['jvm', 'kotlin'].some((language) => facts.languages.includes(language)),
  async run({ fs }) {
    const root = await rootBuild(fs);
    if (!root || (root.path === 'pom.xml' && root.text.includes('<parent>'))) return [];
    const texts = await jvmBuildTexts(fs);
    return texts.some((text) => jvmWarningsAsErrors.test(text)) ? [] : [warningsOff(root.path)];
  },
};

/** scalac's `-Xfatal-warnings` or `-Werror` in the sbt build, or sbt-tpolecat, which sets them. */
export const sbtWarnings: Provider<StrictSetting[]> = {
  id: 'sbt-warnings',
  appliesTo: (facts) => facts.languages.includes('scala'),
  async run({ fs }) {
    if ((await fs.read('build.sbt')) === undefined) return [];
    const texts = await sbtBuildTexts(fs);
    return texts.some((text) => scalaWarningsAsErrors.test(text)) ? [] : [warningsOff('build.sbt')];
  },
};

/** The JVM providers feed the `types` module's `types/strict-off`. */
export const typesRules: ModuleRules = {
  module: 'types',
  providers: [jvmWarnings, sbtWarnings],
  rules: [],
  feeds: ['types/strict-off'],
};

function warningsOff(path: string): StrictSetting {
  return { path, setting: 'warnings-as-errors', message: offMessage };
}

async function rootBuild(fs: FileSystem): Promise<{ path: string; text: string } | undefined> {
  const texts = await Promise.all(roots.map((path) => fs.read(path)));
  const index = texts.findIndex((text) => text !== undefined);
  return index === -1 ? undefined : { path: roots[index] ?? '', text: texts[index] ?? '' };
}
