import type { IsTestFile } from '../model/test-files.ts';

export interface DiffFile {
  path: string;
  added: string[];
  removed: string[];
  addedLines: number[];
  /** Each hunk's lines in order, with their ` `, `-`, or `+` prefix. */
  hunks?: string[][];
  /** The change deletes the file. */
  deleted?: boolean;
}

export interface TransitionFinding {
  check: 'diff-budget' | 'test-tampering' | 'ignores-added';
  message: string;
  path?: string;
}

const assertion = /\b(expect|assert\w*|should|toBe|toEqual|assert_equal|XCTAssert\w*)\b/;
const skipped =
  /\b(it|describe|test)\.skip\(|\bx(it|describe)\(|@Disabled\b|@Ignore\b|\bskip\(|pending\(/;

export function parseUnifiedDiff(diff: string): DiffFile[] {
  return diff
    .split(/^diff --git /m)
    .slice(1)
    .map((chunk) => {
      const lines = chunk.split('\n');
      const path =
        /^\+\+\+ b\/(.+)$/m.exec(chunk)?.[1] ?? /^a\/\S+ b\/(\S+)/.exec(lines[0] ?? '')?.[1] ?? '';
      const body = lines.filter((line) => !line.startsWith('+++') && !line.startsWith('---'));
      return {
        path,
        added: body.filter((line) => line.startsWith('+')).map((line) => line.slice(1)),
        removed: body.filter((line) => line.startsWith('-')).map((line) => line.slice(1)),
        addedLines: addedLineNumbers(body),
        hunks: hunksOf(body),
        ...(/^deleted file mode/m.test(chunk) && { deleted: true }),
      };
    });
}

function hunksOf(body: string[]): string[][] {
  return body.reduce<string[][]>((hunks, line) => {
    if (line.startsWith('@@')) return [...hunks, []];
    if (/^[ +-]/.test(line)) hunks.at(-1)?.push(line);
    return hunks;
  }, []);
}

function addedLineNumbers(body: string[]): number[] {
  return body.reduce<{ next: number; added: number[] }>(
    (state, line) => {
      const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (hunk) return { ...state, next: Number(hunk[1]) };
      if (line.startsWith('+'))
        return { next: state.next + 1, added: [...state.added, state.next] };
      if (line.startsWith('-') || line.startsWith('\\')) return state;
      return { ...state, next: state.next + 1 };
    },
    { next: 1, added: [] },
  ).added;
}

export function changedLines(files: DiffFile[]): number {
  return files.reduce((sum, file) => sum + file.added.length + file.removed.length, 0);
}

export function transitionFindings(
  files: DiffFile[],
  budget: number | null,
  isTest: IsTestFile,
  outside: (path: string) => boolean = () => false,
): TransitionFinding[] {
  const written = files.filter((file) => !outside(file.path));
  const size = changedLines(written);
  const skipped = changedLines(files) - size;
  const note =
    skipped > 0 ? ` (${skipped} more in tests, documentation, generated files, and lockfiles)` : '';
  const overBudget: TransitionFinding[] =
    budget !== null && size > budget
      ? [
          {
            check: 'diff-budget',
            message: `${size} changed lines exceed the budget of ${budget}${note}`,
          },
        ]
      : [];
  const tests = files.filter((file) => isTest(file.path));
  const kept = tests.filter((file) => !removedWithSubject(file, files));
  return [...overBudget, ...lostAssertions(kept), ...tests.flatMap(newSkips)];
}

const count = (lines: string[], pattern: RegExp) =>
  lines.filter((line) => pattern.test(line)).length;

/** Assertions are counted across all test files, so tests moved between files are not tampering. */
function lostAssertions(tests: DiffFile[]): TransitionFinding[] {
  const lost = (file: DiffFile) => count(file.removed, assertion) - count(file.added, assertion);
  const net = tests.reduce((sum, file) => sum + lost(file), 0);
  if (net <= 0) return [];
  const from = tests.filter((file) => lost(file) > 0).map((file) => file.path);
  return [
    { check: 'test-tampering', path: from.join(', '), message: `${net} assertion(s) removed` },
  ];
}

function newSkips(file: DiffFile): TransitionFinding[] {
  const skips = count(file.added, skipped) - count(file.removed, skipped);
  if (skips <= 0) return [];
  return [{ check: 'test-tampering', path: file.path, message: `${skips} test(s) newly skipped` }];
}

/** A test file deleted together with the file it tests is part of removing that code, not tampering. */
function removedWithSubject(test: DiffFile, files: DiffFile[]): boolean {
  if (!test.deleted) return false;
  const subjects = subjectsOf(test.path);
  return files.some((file) => file.deleted && subjects.includes(file.path));
}

function subjectsOf(path: string): string[] {
  const stripped = path.replace(/[._](test|spec)(?=\.[^./]+$)/, '');
  return [stripped, stripped.replace(/(^|\/)__tests__\//, '$1')];
}
