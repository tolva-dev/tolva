import { parseUnifiedDiff } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { patchCoverage } from './patch.ts';

const diff = `diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,2 +1,4 @@
 const a = 1;
+const b = 2;
+// comment
+const c = 3;
diff --git a/README.md b/README.md
--- a/README.md
+++ b/README.md
@@ -1 +1,2 @@
 # x
+more
`;

const lcov = 'SF:/ci/repo/src/a.ts\nDA:1,1\nDA:2,1\nDA:4,0\nend_of_record\n';

describe('patchCoverage', () => {
  it('measures covered executable lines among the added ones', () => {
    const result = patchCoverage(
      parseUnifiedDiff(diff),
      new Map([['lcov.info', lcov]]),
      new Set(['src/a.ts', 'README.md']),
    );
    expect(result).toEqual({
      covered: 1,
      total: 2,
      percent: 50,
      uncovered: [{ path: 'src/a.ts', lines: [4] }],
    });
  });

  it('is unknown when no added line is executable', () => {
    expect(patchCoverage(parseUnifiedDiff(diff), new Map(), new Set(['src/a.ts']))).toEqual({
      covered: 0,
      total: 0,
      percent: null,
      uncovered: [],
    });
  });
});
