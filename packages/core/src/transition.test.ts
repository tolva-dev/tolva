import { describe, expect, it } from 'vitest';
import { changedLines, parseUnifiedDiff, transitionFindings } from './transition.ts';

const diff = `diff --git a/src/a.ts b/src/a.ts
index 1..2 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,2 +1,2 @@
-const a = 1;
+const a = 2;
 const b = 3;
diff --git a/src/a.test.ts b/src/a.test.ts
--- a/src/a.test.ts
+++ b/src/a.test.ts
@@ -1,4 +1,3 @@
-  expect(a).toBe(1);
-  expect(b).toBe(3);
+  expect(a).toBe(2);
+  it.skip('later', () => {});
diff --git a/old.txt b/old.txt
deleted file mode 100644
--- a/old.txt
+++ /dev/null
@@ -1 +0,0 @@
-gone
`;

describe('parseUnifiedDiff', () => {
  it('splits files with added and removed lines', () => {
    const files = parseUnifiedDiff(diff);
    expect(files.map((f) => [f.path, f.added.length, f.removed.length])).toEqual([
      ['src/a.ts', 1, 1],
      ['src/a.test.ts', 2, 2],
      ['old.txt', 0, 1],
    ]);
    expect(changedLines(files)).toBe(7);
    expect(files.map((f) => f.addedLines)).toEqual([[1], [1, 2], []]);
  });
});

describe('transitionFindings', () => {
  it('reports removed assertions, new skips, and diffs over budget', () => {
    expect(transitionFindings(parseUnifiedDiff(diff), 5)).toEqual([
      { check: 'diff-budget', message: '7 changed lines exceed the budget of 5' },
      { check: 'test-tampering', path: 'src/a.test.ts', message: '1 assertion(s) removed' },
      { check: 'test-tampering', path: 'src/a.test.ts', message: '1 test(s) newly skipped' },
    ]);
  });

  it('accepts changes within budget and test edits that keep assertions', () => {
    const edit =
      'diff --git a/x_test.go b/x_test.go\n--- a/x_test.go\n+++ b/x_test.go\n-assert.Equal(t, 1, a)\n+assert.Equal(t, 2, a)\n';
    expect(transitionFindings(parseUnifiedDiff(edit), null)).toEqual([]);
  });
});

describe('transitionFindings across files', () => {
  const file = (path: string, added: string[], removed: string[]) => ({
    path,
    added,
    removed,
    addedLines: [],
  });

  it('does not flag assertions moved from one test file to another', () => {
    const moved = [
      file('a.test.ts', [], ['expect(a).toBe(1);']),
      file('b.test.ts', ['expect(a).toBe(1);'], []),
    ];
    expect(transitionFindings(moved, null)).toEqual([]);
  });

  it('flags a net loss and names the files that lost assertions', () => {
    const lost = [
      file('a.test.ts', [], ['expect(a)', 'expect(b)']),
      file('b.test.ts', ['expect(c)'], []),
    ];
    expect(transitionFindings(lost, null)).toEqual([
      { check: 'test-tampering', path: 'a.test.ts', message: '1 assertion(s) removed' },
    ]);
  });
});
