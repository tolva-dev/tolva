import { ciScript, ciStep, filesMention, type FileSystem } from '@tolva/plugin';

export const setupJava = 'actions/setup-java';
export const reportGenerator = 'danielpalme/ReportGenerator-GitHub-Action';
export const lcovPath = 'reports/lcov.info';
export const junitDirectory = 'reports/junit';

/** Sets up Java from the repository's version file, or the current LTS line. */
export async function javaSetup(
  fs: FileSystem,
  pin: (action: string) => string,
  cache: 'gradle' | 'maven',
): Promise<string[]> {
  const versionFile = await firstPresent(fs, ['.java-version', '.sdkmanrc']);
  return ciStep([
    `uses: ${pin(setupJava)}`,
    'with:',
    '  distribution: temurin',
    versionFile ? `  java-version-file: ${versionFile}` : "  java-version: '21'",
    `  cache: ${cache}`,
  ]);
}

/** Copies the JUnit XML files every module wrote into one directory, also after failed tests. */
export function collectJunit(pattern: string): string[] {
  return ciScript(
    'Collect JUnit',
    [`mkdir -p ${junitDirectory}`, `find . -path '${pattern}' -exec cp {} ${junitDirectory}/ \\;`],
    true,
  );
}

/** Converts JaCoCo XML into one lcov file whose paths point at the sources in the repository. */
export function jacocoToLcov(pin: (action: string) => string, reports: string): string[] {
  return [
    ...ciStep([
      'name: Find source directories',
      'id: sources',
      'if: ${{ !cancelled() }}',
      'run: |',
      `  dirs=$(find "$PWD" -type d \\( -path '*/src/main/java' -o -path '*/src/main/kotlin' \\) -not -path '*/build/*' | paste -sd ';' -)`,
      '  echo "dirs=$dirs" >> "$GITHUB_OUTPUT"',
    ]),
    ...ciStep([
      'name: Convert JaCoCo coverage to lcov',
      'if: ${{ !cancelled() }}',
      `uses: ${pin(reportGenerator)}`,
      'with:',
      `  reports: '${reports}'`,
      '  sourcedirs: ${{ steps.sources.outputs.dirs }}',
      '  targetdir: reports',
      '  reporttypes: lcov',
    ]),
  ];
}

/** Whether any file matching the globs mentions `word`. */
export async function buildFilesMention(
  fs: FileSystem,
  globs: readonly string[],
  word: string,
): Promise<boolean> {
  const paths = (await Promise.all(globs.map((glob) => fs.glob(glob)))).flat();
  return filesMention(fs, paths, word);
}

async function firstPresent(fs: FileSystem, paths: readonly string[]): Promise<string | undefined> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return paths.find((_, index) => texts[index] !== undefined);
}
