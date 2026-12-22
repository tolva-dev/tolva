import { describe, expect, it } from 'vitest';
import { codeMetrics } from './code-metrics.ts';
import type { RuleInput } from './contract.ts';
import { measuredProductFiles, rawValueRule } from './measured-files.ts';

const file = (path: string) => ({ path, functions: [] });
const input = (outputs: Map<string, unknown>) =>
  ({ outputs, facts: {}, ecosystems: [], config: undefined }) as unknown as RuleInput;

describe('measuredProductFiles', () => {
  it('leaves out tests and generated files', () => {
    const files = [file('src/a.ts'), file('src/a.test.ts'), file('dist/a.js')];
    const paths = measuredProductFiles(input(new Map([[codeMetrics.id, files]])))?.map(
      (f) => f.path,
    );
    expect(paths).toEqual(['src/a.ts']);
  });

  it('is undefined where the engine did not run', () => {
    expect(measuredProductFiles(input(new Map()))).toBeUndefined();
  });
});

describe('rawValueRule', () => {
  it('is an informational maintainability metric, lower is better, unless given', () => {
    const rule = rawValueRule({ id: 'x/y', summary: 's', unit: 'n', of: (files) => files.length });
    expect(rule).toMatchObject({ aspect: 'maintainability', uses: [codeMetrics.id] });
    expect(rule.metric).toMatchObject({ direction: 'down', unit: 'n', informational: true });
    const files = [file('src/a.ts'), file('src/a.test.ts')];
    expect(rule.metric?.value(input(new Map([[codeMetrics.id, files]])))).toBe(1);
    expect(rule.metric?.value(input(new Map()))).toBeUndefined();
    expect(rule.detect(input(new Map()))).toEqual([]);
  });

  it('measures the files a scope accepts, for a package', () => {
    const rule = rawValueRule({ id: 'x/y', summary: 's', unit: 'n', of: (files) => files.length });
    const files = [file('a/x.ts'), file('a/y.ts'), file('b/z.ts')];
    const measured = input(new Map([[codeMetrics.id, files]]));
    expect(rule.metric?.within?.(measured, (path) => path.startsWith('a/'))).toBe(2);
    expect(rule.metric?.within?.(input(new Map()), () => true)).toBeUndefined();
  });
});
