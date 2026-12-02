import { describe, expect, it } from 'vitest';
import { codeMetrics } from './code-metrics.ts';
import type { RuleInput } from './contract.ts';
import { measuredProductFiles } from './measured-files.ts';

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
