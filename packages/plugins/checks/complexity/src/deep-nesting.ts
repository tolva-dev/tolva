import type { Rule } from '@tolva/core';
import { codeMetrics, measuredProductFiles } from '@tolva/plugin';
import { defaultOf, functionSignal, limitOf } from './budget.ts';

export const deepNesting: Rule = {
  id: 'complexity/deep-nesting',
  summary:
    'Functions nested deeper than the budget (modules.complexity.maxNesting, default 4), measured by tolva-metrics',
  aspect: 'maintainability',
  severity: 'low',
  uses: [codeMetrics.id],
  thresholds: [{ key: 'maxNesting', default: defaultOf('maxNesting') }],
  brief:
    'Flatten the nesting of this function: return early, invert conditions, and extract inner blocks into well-named helpers. Keep its behavior and signature unchanged.',
  detect: (input) => {
    const max = limitOf(input.config, 'maxNesting');
    return (measuredProductFiles(input) ?? []).flatMap((file) =>
      file.functions
        .filter((fn) => fn.nesting > max)
        .map((fn) =>
          functionSignal(
            deepNesting,
            { path: file.path, name: fn.name, startLine: fn.start, endLine: fn.end },
            `nesting depth ${fn.nesting}, over the budget of ${max}`,
            { nesting: fn.nesting, max },
          ),
        ),
    );
  },
};
