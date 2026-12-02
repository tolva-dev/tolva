import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const fixtures = resolve('crates/tolva-metrics/tests/fixtures');

/** The languages whose fixture the build measures differently from its `expected.json`. */
export function failingFixtures(command: string, prefix: readonly string[]): string[] {
  const languages = readdirSync(fixtures, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  return languages.filter((language) => !measuresAsExpected(command, prefix, language));
}

/** Starts in the fixture, so the WASI runner opens the fixtures directory alone, as for a tool run. */
function measuresAsExpected(command: string, prefix: readonly string[], language: string) {
  const root = join(fixtures, language);
  const run = spawnSync(command, [...prefix, '--root', root], { cwd: root, encoding: 'utf8' });
  if (run.status !== 0) return false;
  const expected: unknown = JSON.parse(readFileSync(join(root, 'expected.json'), 'utf8'));
  return isDeepStrictEqual(JSON.parse(run.stdout), expected);
}

// Runs a build of tolva-metrics over the golden fixtures: `engine-golden.ts <command> [args]`, with
// absolute paths, since it starts in each fixture.
if (import.meta.main) {
  const [command, ...prefix] = process.argv.slice(2);
  if (command === undefined) throw new Error('usage: engine-golden.ts <command> [args]');
  const failing = failingFixtures(command, prefix);
  if (failing.length > 0) throw new Error(`differs from expected.json: ${failing.join(', ')}`);
  process.stdout.write('tolva-metrics measures every golden fixture as expected\n');
}
