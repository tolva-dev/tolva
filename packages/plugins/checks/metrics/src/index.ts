import { outputOf, signalOf, type Module, type Plugin, type Rule } from '@tolva/core';
import { isTestFile, sourceFiles } from '@tolva/plugin';

const defaultMaxLines = 400;

export const longFiles: Rule = {
  id: 'metrics/long-files',
  summary:
    'Non-test source files longer than the line budget (modules.metrics.maxLines, default 400)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [sourceFiles.id],
  thresholds: [{ key: 'maxLines', default: defaultMaxLines }],
  brief:
    'Split this file into smaller modules along its existing responsibilities. Move code without changing behavior, keep the public exports working, and update imports.',
  detect: (input) => {
    const max = maxLinesOf(input.config);
    return outputOf(input, sourceFiles)
      .filter((file) => !isTestFile(file.path))
      .map((file) => ({
        path: file.path,
        lines: file.lines.length - (file.lines.at(-1) === '' ? 1 : 0),
      }))
      .filter((file) => file.lines > max)
      .toSorted((a, b) => b.lines - a.lines)
      .map((file) =>
        signalOf(longFiles, 'metrics', {
          target: { kind: 'file', id: file.path },
          location: { path: file.path, startLine: 1 },
          message: `${file.lines} lines, over the budget of ${max}`,
          value: { lines: file.lines, max },
          key: [file.path],
          fixable: 'agent',
        }),
      );
  },
};

export const metrics: Module = {
  id: 'metrics',
  summary: 'Code metrics: file length',
  appliesTo: () => true,
  providers: [sourceFiles],
  rules: [longFiles],
};

function maxLinesOf(config: unknown): number {
  const value = (config as { maxLines?: unknown } | undefined)?.maxLines;
  return typeof value === 'number' && value > 0 ? value : defaultMaxLines;
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-metrics', modules: [metrics] };

export default plugin;
