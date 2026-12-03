import type { MeasuredFunction, MeasuredSmell, MeasuredTest } from '@tolva/plugin';

/** One engine file with the given smells, tests, and functions. */
export interface FileSpec {
  path: string;
  language?: string;
  smells?: Partial<MeasuredSmell>[];
  tests?: Partial<MeasuredTest>[];
  functions?: Partial<MeasuredFunction>[];
}

/** The engine's JSON report over `files`. */
export function engineReport(...files: FileSpec[]): string {
  return JSON.stringify({ schema: 2, files: files.map(file) });
}

function file({ path, language = 'typescript', smells, tests, functions = [] }: FileSpec) {
  return {
    path,
    language,
    lines: 10,
    code: 10,
    comment: 0,
    blank: 0,
    commentDensity: 0,
    functions,
    ...(smells && { smells: smells.map((smell) => ({ kind: 'magic-number', line: 1, ...smell })) }),
    ...(tests && { tests: tests.map(test) }),
  };
}

function test(spec: Partial<MeasuredTest>): MeasuredTest {
  return {
    name: 't',
    start: 1,
    end: 5,
    assertions: 1,
    skipped: false,
    focused: false,
    sleeps: 0,
    conditionals: 0,
    ...spec,
  };
}
