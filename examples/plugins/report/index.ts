// A report format: one more file format a CI contract artifact may arrive in, here TAP output for
// `tolva-tests`. tolva parses each file with the first format of the artifact whose `sniff` accepts
// it, so modules and Verify see only the normalized `TestCase` records. The producer beside it
// writes that report in CI, and `tolva measure` collects it into the measurement bundle.
import {
  definePlugin,
  reportArtifacts,
  type Producer,
  type ReportFormat,
  type TestCase,
} from '@tolva/plugin';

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

const tapReport = 'reports/tests.tap';

export const tapTests: Producer = {
  id: 'tap-tests',
  summary: 'Test results from node --test as TAP',
  side: 'repository',
  artifact: { name: reportArtifacts.tests, format: 'TAP' },
  reports: async ({ facts }) => (facts.languages.includes('javascript') ? [tapReport] : []),
  steps: async () => [
    '      - name: Test with TAP output',
    `        run: mkdir -p reports && node --test --test-reporter=tap > ${tapReport}`,
  ],
};

export default definePlugin({ name: 'tolva-plugin-tap', reports: [tap], producers: [tapTests] });
