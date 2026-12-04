import type { FileSystem } from '@tolva/plugin';

/** Maven and Gradle build files read as text, with convention plugins and version catalogs. */
const gradleAndMaven = '**/{pom.xml,*.gradle,*.gradle.kts,libs.versions.toml}';
/** sbt builds: the root build and the plugin definitions under `project/`. */
const sbt = '{build.sbt,project/*.sbt}';
const limit = 200;

/** The texts of the repository's Maven and Gradle build files, up to a bounded number. */
export function jvmBuildTexts(fs: FileSystem): Promise<string[]> {
  return textsOf(fs, gradleAndMaven);
}

/** The texts of the repository's sbt build files. */
export function sbtBuildTexts(fs: FileSystem): Promise<string[]> {
  return textsOf(fs, sbt);
}

async function textsOf(fs: FileSystem, glob: string): Promise<string[]> {
  const paths = (await fs.glob(glob)).slice(0, limit);
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return texts.filter((text) => text !== undefined);
}
