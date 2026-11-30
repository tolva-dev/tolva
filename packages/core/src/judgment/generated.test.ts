import { describe, expect, it } from 'vitest';
import { generatedPaths, outsideBudget } from './generated.ts';
import { parseUnifiedDiff, transitionFindings } from './transition.ts';
import { testFiles } from '../model/test-files.ts';

const lockfiles = ['pnpm-lock.yaml', 'Cargo.lock'];

describe('generatedPaths', () => {
  it('knows lockfiles and linguist-generated patterns', () => {
    const generated = generatedPaths(
      '# generated\n*.snap linguist-generated\n/packages/plugin/src/agent-schemas.json linguist-generated=true\ndocs/** -diff\n',
      lockfiles,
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

describe('outsideBudget', () => {
  it.each([
    ['README.md', true],
    ['docs/guide/setup.ts', true],
    ['packages/cli/CHANGELOG.MD', true],
    ['site/content/a.mdx', true],
    ['pnpm-lock.yaml', true],
    ['vendor/api.ts', true],
    ['manual/intro.txt', true],
    ['requirements.txt', false],
    ['src/docs.ts', false],
    ['src/a.test.ts', true],
    ['src/a.ts', false],
  ])('%s → %s', (path, expected) => {
    const attributes = 'vendor/** linguist-generated\nmanual/** linguist-documentation=true';
    expect(outsideBudget(attributes, lockfiles, testFiles([]))(path)).toBe(expected);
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
    expect(
      transitionFindings(files, 10, testFiles([]), generatedPaths(undefined, lockfiles)),
    ).toEqual([]);
    expect(
      transitionFindings(files, 4, testFiles([]), generatedPaths(undefined, lockfiles)),
    ).toEqual([
      {
        check: 'diff-budget',
        message:
          '5 changed lines exceed the budget of 4 (50 more in tests, documentation, generated files, and lockfiles)',
      },
    ]);
    expect(transitionFindings(files, 10, testFiles([]))).toHaveLength(1);
  });
});
