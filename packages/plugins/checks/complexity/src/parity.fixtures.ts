import { readdirSync, readFileSync } from 'node:fs';
import type { MeasuredFile } from '@tolva/plugin';

const fixtures = new URL('../../../../../crates/tolva-metrics/tests/fixtures/', import.meta.url);

/**
 * The engine's slice 1 fixtures as one engine report, paths relative to the fixtures directory as
 * lizard recorded them, and lizard's recorded CSV of the same files.
 */
export function recorded(): { engine: string; lizard: string } {
  const languages = readdirSync(fixtures, { withFileTypes: true }).filter((each) =>
    each.isDirectory(),
  );
  const files = languages.flatMap(({ name }) => expectedFiles(name));
  return {
    engine: JSON.stringify({ schema: 1, files }),
    lizard: readFileSync(new URL('lizard.csv', fixtures), 'utf8'),
  };
}

/** Where tolva-metrics differs from lizard on purpose (`crates/tolva-metrics/tests/parity.rs`). */
export const differences = [
  'go/sample.go:39',
  'ruby/sample.rb:27',
  'ruby/sample.rb:35',
  'tsx/sample.tsx:6',
];

function expectedFiles(language: string): MeasuredFile[] {
  const text = readFileSync(new URL(`${language}/expected.json`, fixtures), 'utf8');
  const report = JSON.parse(text) as { files: MeasuredFile[] };
  return report.files.map((file) => ({ ...file, path: `${language}/${file.path}` }));
}
