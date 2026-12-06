import { spawnSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { tempDir } from '../packages/cli/src/runtime/storage/temp.ts';

const fixtures = resolve('crates/tolva-metrics/tests/fixtures');
const stored = '.fixture';

/** The languages whose fixture the build measures differently from its `expected.json`. */
export async function failingFixtures(command: string, prefix: readonly string[]) {
  const languages = readdirSync(fixtures, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const measured = await Promise.all(
    languages.map((language) => measuresAsExpected(command, prefix, language)),
  );
  return languages.filter((_, index) => !measured[index]);
}

/**
 * Starts in a copy of the fixture under real names (sources are stored as `<name>.fixture`), so the
 * WASI runner opens that directory alone, as for a tool run.
 */
async function measuresAsExpected(command: string, prefix: readonly string[], language: string) {
  const root = await copied(language);
  try {
    const run = spawnSync(command, [...prefix, '--root', root], { cwd: root, encoding: 'utf8' });
    if (run.status !== 0) return false;
    const expected: unknown = JSON.parse(
      readFileSync(join(fixtures, language, 'expected.json'), 'utf8'),
    );
    return isDeepStrictEqual(JSON.parse(run.stdout), expected);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

async function copied(language: string): Promise<string> {
  const root = await tempDir(`golden-${language}-`);
  cpSync(join(fixtures, language), root, { recursive: true });
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith(stored))
    .forEach((path) => renameSync(join(root, path), join(root, path.slice(0, -stored.length))));
  return root;
}

// Runs a build of tolva-metrics over the golden fixtures: `engine-golden.ts <command> [args]`, with
// absolute paths, since it starts in each fixture.
if (import.meta.main) {
  const [command, ...prefix] = process.argv.slice(2);
  if (command === undefined) throw new Error('usage: engine-golden.ts <command> [args]');
  const failing = await failingFixtures(command, prefix);
  if (failing.length > 0) throw new Error(`differs from expected.json: ${failing.join(', ')}`);
  process.stdout.write('tolva-metrics measures every golden fixture as expected\n');
}
