import { outputOf, type Rule } from '@tolva/core';
import { sourceFiles } from '@tolva/plugin';
import { scanFiles } from './scan.ts';

export const typeCoverage: Rule = {
  id: 'types/coverage',
  summary:
    'Code lines free of type escapes in non-test sources of typed languages, in percent (raw value)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [sourceFiles.id],
  detect: () => [],
  metric: {
    direction: 'up',
    unit: '%',
    informational: true,
    value: (input) => {
      const files = scanFiles(outputOf(input, sourceFiles), input.ecosystems);
      const code = files.reduce((sum, file) => sum + file.code, 0);
      const escaped = files.reduce((sum, file) => sum + file.count, 0);
      return code === 0 ? undefined : Math.round(10_000 * (1 - escaped / code)) / 100;
    },
  },
};
