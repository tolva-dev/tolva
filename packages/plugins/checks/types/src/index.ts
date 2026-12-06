import {
  outputOf,
  signalOf,
  type Module,
  type Plugin,
  type Rule,
  type RuleInput,
} from '@tolva/core';
import { sourceFiles } from '@tolva/plugin';
import { typeCoverage } from './coverage.ts';
import { escapeSpecs, scanFiles } from './scan.ts';
import { strictOff, strictProviders } from './strict.ts';

export { typeCoverage } from './coverage.ts';
export { strictOff } from './strict.ts';

export const typeEscapes: Rule = {
  id: 'types/escapes',
  summary: 'Type escapes such as any, @ts-ignore, and type: ignore in non-test code',
  aspect: 'maintainability',
  severity: 'low',
  uses: [sourceFiles.id],
  brief:
    'Replace these type escapes with precise types, narrowing, or a typed wrapper. Keep behavior the same; when an escape is truly needed, leave it with a comment saying why.',
  metric: {
    direction: 'down',
    unit: 'escapes',
    value: (input) => escapesIn(input).reduce((sum, file) => sum + file.count, 0),
    within: (input, inside) =>
      escapesIn(input)
        .filter((file) => inside(file.path))
        .reduce((sum, file) => sum + file.count, 0),
  },
  detect: (input) =>
    escapesIn(input)
      .toSorted((a, b) => b.count - a.count)
      .map((file) =>
        signalOf(typeEscapes, 'types', {
          target: { kind: 'file', id: file.path },
          location: { path: file.path, startLine: file.firstLine },
          message: `${file.count} type escape(s)`,
          value: { count: file.count },
          key: [file.path],
          fixable: 'agent',
        }),
      ),
};

/**
 * Type safety; the ecosystems bring the escapes it counts and feed `types/strict-off` with their
 * compiler settings. It applies to the languages with escapes and where a fed provider applies.
 */
export const types: Module = {
  id: 'types',
  summary:
    'Type safety: escapes from the type checker, the share of code free of them, and strict compiler settings',
  appliesTo: (facts, ecosystems = []) =>
    escapeSpecs(ecosystems).some((spec) => facts.languages.includes(spec.language)) ||
    strictProviders(ecosystems).some((provider) => provider.appliesTo?.(facts, ecosystems) ?? true),
  providers: [sourceFiles],
  rules: [typeEscapes, typeCoverage, strictOff],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-types', modules: [types] };

export default plugin;

function escapesIn(input: RuleInput) {
  return scanFiles(outputOf(input, sourceFiles), input.ecosystems).filter((file) => file.count > 0);
}
