// A report format: one more file format a CI contract artifact may arrive in, here TAP output for
// `tolva-tests`. tolva parses each file with the first format of the artifact whose `sniff` accepts
// it, so modules and Verify see only the normalized `TestCase` records.
import { definePlugin, reportArtifacts, type ReportFormat, type TestCase } from '@tolva/plugin';

const result = /^(not )?ok\b\s*\d*\s*(?:-\s*)?([^#]*)(#\s*(?:skip|todo)\b)?/i;

function testCaseOf(line: string): TestCase[] {
  const [match, failed, name = '', directive] = result.exec(line.trim()) ?? [];
  if (!match || directive) return [];
  return [
    {
      name: name.trim(),
      classname: 'tap',
      file: undefined,
      seconds: 0,
      failed: failed !== undefined,
      retried: false,
    },
  ];
}

export const tap: ReportFormat<TestCase> = {
  id: 'tap',
  artifact: reportArtifacts.tests,
  sniff: (path, text) => path.endsWith('.tap') || text.startsWith('TAP version'),
  parse: (text) => text.split('\n').flatMap(testCaseOf),
};

export default definePlugin({ name: 'tolva-plugin-tap', reports: [tap] });
