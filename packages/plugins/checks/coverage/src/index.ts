import {
  outputOf,
  relativeTo,
  reportArtifacts,
  signalOf,
  type FileCoverage,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
  type Signal,
} from '@tolva/core';
import { describeRanges, rangesOf } from './ranges.ts';

export const lcov: Provider<FileCoverage[]> = {
  id: 'lcov-coverage',
  async run({ reports, fs }) {
    const known = new Set(await fs.glob('**/*'));
    const records = await reports.read(reportArtifacts.coverage);
    return records.flatMap((record) => {
      const path = relativeTo(record.path, known);
      return path ? [{ ...record, path }] : [];
    });
  },
};

const brief = [
  'Add tests that run the uncovered lines listed for this file, exercising the behaviour it has',
  'today through its public interface. Change only test files: extend the existing tests of this',
  'file or add a test file next to them, with the framework and conventions the repository already',
  'uses. Do not modify, move, or reformat any source file, and do not change existing assertions.',
  'Assert what the code does now; if that looks wrong, keep the test to the current behaviour and',
  'propose a followup intent instead of fixing it.',
].join(' ');

export const lineCoverage: Rule = {
  id: 'coverage/lines',
  summary:
    'Share of executable lines covered by tests; signals are the files with the lowest coverage',
  aspect: 'maintainability',
  severity: 'low',
  uses: [lcov.id],
  brief,
  agentFix: {
    changes: 'tests',
    batch: 1,
    remeasure: reportArtifacts.coverage,
    improved: (before, after) => uncoveredOf(after) < uncoveredOf(before),
  },
  metric: {
    direction: 'up',
    unit: '%',
    value: (input) => lineShare(outputOf(input, lcov)),
    within: (input, inside) => lineShare(outputOf(input, lcov).filter((file) => inside(file.path))),
  },
  detect: (input) =>
    outputOf(input, lcov)
      .filter((file) => file.uncovered.length > 0)
      .toSorted((a, b) => shareOf(a) - shareOf(b) || b.uncovered.length - a.uncovered.length)
      .map(signalFor),
};

export const coverage: Module = {
  id: 'coverage',
  summary: 'Test coverage from the tolva-coverage CI artifact (lcov or Cobertura)',
  appliesTo: () => true,
  requires: { artifacts: [reportArtifacts.coverage] },
  providers: [lcov],
  rules: [lineCoverage],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-coverage', modules: [coverage] };

export default plugin;

function signalFor(file: FileCoverage): Signal {
  const ranges = rangesOf(file.uncovered);
  return signalOf(lineCoverage, 'coverage', {
    target: { kind: 'file', id: file.path },
    location: { path: file.path, startLine: ranges[0]?.[0] ?? 1 },
    message: `${file.uncovered.length} of ${file.found} lines uncovered: ${describeRanges(ranges)}`,
    value: { uncovered: file.uncovered.length, found: file.found, ranges },
    key: [file.path],
    fixable: 'agent',
  });
}

function shareOf(file: FileCoverage): number {
  return file.found === 0 ? 1 : file.hit / file.found;
}

function uncoveredOf(signal: Signal): number {
  const uncovered = signal.value.uncovered;
  return typeof uncovered === 'number' ? uncovered : Number.POSITIVE_INFINITY;
}

function lineShare(files: FileCoverage[]): number | undefined {
  const found = files.reduce((sum, file) => sum + file.found, 0);
  const hit = files.reduce((sum, file) => sum + file.hit, 0);
  return found === 0 ? undefined : Math.round((hit / found) * 1000) / 10;
}
