import type { FileSystem, Locked, LockfileSpec } from '@tolva/plugin';

const lockLine = /^([\w.-]+:[\w.-]+):([^:=\s]+)=(.*)$/;
const declaration = /^\s*\w+\s*\(?\s*["']([\w.-]+:[\w.-]+)(?::[^"']*)?["']/gm;
const buildScripts = ['build.gradle.kts', 'build.gradle'];

/**
 * The root gradle.lockfile, expected where the root build script locks every configuration and
 * declares dependencies. Gradle resolves one version of a module per configuration, so the
 * configurations a line names are its environment.
 */
export const gradleLockfile: LockfileSpec = {
  path: 'gradle.lockfile',
  packageManager: 'gradle',
  parse: gradleLocked,
  expected: async (fs) => ((await lockedDeclarations(fs)).length > 0 ? ['gradle.lockfile'] : []),
  unlocked: async (text, fs) => {
    const locked = new Set(gradleLocked(text).map(({ name }) => name));
    const declared = await lockedDeclarations(fs);
    return [...new Set(declared)].filter((name) => !locked.has(name)).toSorted();
  },
};

/** The `group:artifact:version=configurations` lines of a gradle.lockfile. */
function gradleLocked(text: string): Locked[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const [, name, version, environment] = lockLine.exec(line.trim()) ?? [];
    return name && version ? [{ name, version, ...(environment && { environment }) }] : [];
  });
}

/** The literal `group:artifact` coordinates of a root build script that locks every configuration. */
async function lockedDeclarations(fs: FileSystem): Promise<string[]> {
  const texts = await Promise.all(buildScripts.map((path) => fs.read(path)));
  const script = texts.find((text) => text !== undefined) ?? '';
  if (!script.includes('lockAllConfigurations')) return [];
  return [...script.matchAll(declaration)].map((match) => match[1] ?? '');
}
