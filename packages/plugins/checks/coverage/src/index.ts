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
} from '@tolva/core';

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
  summary: 'Test coverage from the tolva-coverage CI artifact (lcov or Cobertura)',
  appliesTo: () => true,
  requires: { artifacts: [reportArtifacts.coverage] },
  providers: [lcov],
  rules: [lineCoverage],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-coverage', modules: [coverage] };

export default plugin;
