import { describe, expect, it } from 'vitest';
import { generatedPaths } from './generated.ts';
import { parseUnifiedDiff, transitionFindings } from './transition.ts';

describe('generatedPaths', () => {
  it('knows lockfiles and linguist-generated patterns', () => {
    const generated = generatedPaths(
      '# generated\n*.snap linguist-generated\n/packages/plugin/src/agent-schemas.json linguist-generated=true\ndocs/** -diff\n',
    );
    expect(
      [
        'pnpm-lock.yaml',
        'sub/Cargo.lock',
        'a/b.snap',
        'packages/plugin/src/agent-schemas.json',
      ].every(generated),
    ).toBe(true);
    expect(['src/a.ts', 'docs/x.md', 'other/agent-schemas.json'].some(generated)).toBe(false);
    expect(generatedPaths(undefined)('src/a.ts')).toBe(false);
  });
});

describe('diff budget', () => {
  const file = (path: string, lines: number) =>
    [
      `diff --git a/${path} b/${path}`,
      `--- a/${path}`,
      `+++ b/${path}`,
      `@@ -0,0 +1,${lines} @@`,
      ...Array.from({ length: lines }, (_, i) => `+line ${i}`),
      '',
    ].join('\n');

  it('counts only files people write and says how much it left out', () => {
    const files = parseUnifiedDiff(file('src/a.ts', 5) + file('pnpm-lock.yaml', 50));
    expect(transitionFindings(files, 10, generatedPaths(undefined))).toEqual([]);
    expect(transitionFindings(files, 4, generatedPaths(undefined))).toEqual([
      {
        check: 'diff-budget',
        message:
          '5 changed lines exceed the budget of 4 (50 more in generated files and lockfiles)',
      },
    ]);
    expect(transitionFindings(files, 10)).toHaveLength(1);
  });
});
