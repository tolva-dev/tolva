import { parseUnifiedDiff, testFiles } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { summarizeChange } from './change-summary.ts';

const diff = [
  'diff --git a/docs/a.md b/docs/a.md',
  '+++ b/docs/a.md',
  '@@ -1,1 +1,2 @@',
  ' a',
  '+b',
  'diff --git a/src/a.test.ts b/src/a.test.ts',
  'deleted file mode 100644',
  '--- a/src/a.test.ts',
  '+++ /dev/null',
  '-x',
  'diff --git a/pnpm-lock.yaml b/pnpm-lock.yaml',
  '+++ b/pnpm-lock.yaml',
  '+y',
].join('\n');

describe('summarizeChange', () => {
  it('counts lines per file and names the first matching area, or other', () => {
    const files = parseUnifiedDiff(diff);
    const generated = (path: string) => path === 'pnpm-lock.yaml';
    const outside = (path: string) => path !== 'src/a.ts';
    const summary = summarizeChange(files, { generated, outside, test: testFiles([]) }, 300, {
      docs: ['docs/**'],
    });
    expect(summary.budget).toBe(300);
    expect(summary.files.map((file) => [file.path, file.added, file.removed, file.area])).toEqual([
      ['docs/a.md', 1, 0, 'docs'],
      ['src/a.test.ts', 0, 1, 'other'],
      ['pnpm-lock.yaml', 1, 0, 'other'],
    ]);
    expect(summary.files[1]).toMatchObject({ deleted: true, test: true, generated: false });
    expect(summary.files.map((file) => file.counted)).toEqual([false, false, false]);
    expect(summary.files[2]?.generated).toBe(true);
  });

  it('leaves areas out when none are configured', () => {
    const [file] = summarizeChange(
      parseUnifiedDiff(diff),
      { generated: () => false, outside: () => false, test: () => false },
      null,
    ).files;
    expect(file).not.toHaveProperty('area');
  });
});
