import { outputOf, type Module, type Provider, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { parseLcov, relativeTo, type FileCoverage } from './lcov.ts';

export const coverageArtifact = 'tolva-coverage';

export const lcov: Provider<FileCoverage[]> = {
  id: 'lcov-coverage',
  async run({ artifacts, fs }) {
    const files = (await artifacts.get(coverageArtifact)) ?? new Map<string, string>();
    const known = new Set(await fs.glob('**/*'));
    const records = [...files.entries()]
      .filter(([name]) => name.endsWith('.info'))
      .flatMap(([, text]) => parseLcov(text));
    return records.flatMap((record) => {
      const path = relativeTo(record.path, known);
      return path ? [{ ...record, path }] : [];
    });
  },
};

export const lineCoverage: Rule = {
  id: 'coverage/lines',
  summary:
    'Share of executable lines covered by tests; signals are the files with the most uncovered lines',
  aspect: 'maintainability',
  severity: 'low',
  uses: [lcov.id],
  metric: {
    direction: 'up',
    unit: '%',
    value: (input) => {
      const files = outputOf(input, lcov);
      const found = files.reduce((sum, file) => sum + file.found, 0);
      const hit = files.reduce((sum, file) => sum + file.hit, 0);
      return found === 0 ? undefined : Math.round((hit / found) * 1000) / 10;
    },
  },
  detect: (input) =>
    outputOf(input, lcov)
      .filter((file) => file.uncovered.length > 0)
      .toSorted((a, b) => b.uncovered.length - a.uncovered.length)
      .map((file) =>
        signalOf(lineCoverage, 'coverage', {
          target: { kind: 'file', id: file.path },
          location: { path: file.path, startLine: file.uncovered[0] ?? 1 },
          message: `${file.uncovered.length} of ${file.found} lines uncovered`,
          value: { uncovered: file.uncovered.length, found: file.found },
          key: [file.path],
          fixable: 'agent',
        }),
      ),
};

export const coverage: Module = {
  id: 'coverage',
  summary: 'Test coverage from the tolva-coverage CI artifact (lcov)',
  appliesTo: () => true,
  requires: { artifacts: [coverageArtifact] },
  providers: [lcov],
  rules: [lineCoverage],
};
