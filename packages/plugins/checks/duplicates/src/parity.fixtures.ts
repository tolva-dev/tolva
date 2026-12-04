import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { CloneGroup, ComparedFile } from './engine.ts';

const fixtures = new URL('../../../../../crates/tolva-metrics/tests/clones/', import.meta.url);

/** Where tolva-metrics differs from jscpd on purpose (`crates/tolva-metrics/tests/duplicates_parity.rs`). */
export const differences = ['python/export.py', 'ruby/greeter.rb'];

/**
 * The engine's duplicate fixtures as one engine report, paths relative to the fixtures directory as
 * jscpd recorded them, and jscpd's recorded clones of the same files as its JSON report.
 */
export function recorded(): { engine: string; jscpd: string } {
  const languages = readdirSync(fixtures, { withFileTypes: true }).filter((each) =>
    each.isDirectory(),
  );
  const reports = languages.map(({ name }) => expectedReport(name));
  const groups = reports.flatMap((report) => report.groups);
  const files = reports.flatMap((report) => report.files);
  return {
    engine: JSON.stringify({ schema: 1, groups, files }),
    jscpd: JSON.stringify({ duplicates: recordedClones().map(jscpdDuplicate) }),
  };
}

interface Side {
  name: string;
  start: number;
  end: number;
}

interface RecordedClone {
  format: string;
  tokens: number;
  lines: number;
  first: Side;
  second: Side;
}

function expectedReport(language: string): { groups: CloneGroup[]; files: ComparedFile[] } {
  const text = readFileSync(new URL(`${language}/expected.json`, fixtures), 'utf8');
  const report = JSON.parse(text) as { groups: CloneGroup[]; files: ComparedFile[] };
  const prefixed = <T extends { path: string }>(each: T) => ({
    ...each,
    path: `${language}/${each.path}`,
  });
  return {
    groups: report.groups.map((group) => ({
      ...group,
      locations: group.locations.map(prefixed),
    })),
    files: report.files.map(prefixed),
  };
}

function recordedClones(): RecordedClone[] {
  return JSON.parse(readFileSync(new URL('jscpd.json', fixtures), 'utf8')) as RecordedClone[];
}

/** A clone as jscpd's report has it, its fragment the lines of the first side as jscpd reads them. */
function jscpdDuplicate({ format, tokens, lines, first, second }: RecordedClone) {
  const text = readFileSync(storedAs(first.name), 'utf8');
  const fragment = text
    .split('\n')
    .slice(first.start - 1, first.end)
    .join('\n');
  return { format, tokens, lines, fragment, firstFile: first, secondFile: second };
}

/** Where a fixture is stored: JavaScript and TypeScript sources carry a `.fixture` suffix. */
function storedAs(name: string): URL {
  const plain = new URL(name, fixtures);
  return existsSync(plain) ? plain : new URL(`${name}.fixture`, fixtures);
}
