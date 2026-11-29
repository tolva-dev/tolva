import { outputOf, type Module, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { isTestFile, sourceFiles, type SourceFile } from '../shared/source-files.ts';
import { tsconfig } from './tsconfig.ts';

const typed = ['.ts', '.tsx', '.mts', '.cts', '.py'];
const typescriptEscape = new RegExp(
  [
    String.raw`(?::|\bas)\s*any\b`,
    '<any>',
    String.raw`\bany\[\]`,
    '@ts-ignore',
    '@ts-nocheck',
  ].join('|'),
);
const pythonEscape = /#\s*type:\s*ignore|(?::|->)\s*Any\b/;
const strings = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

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
    value: (input) =>
      escapesIn(outputOf(input, sourceFiles)).reduce((sum, file) => sum + file.count, 0),
  },
  detect: (input) =>
    escapesIn(outputOf(input, sourceFiles))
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

export const strictOff: Rule = {
  id: 'types/strict-off',
  summary: 'TypeScript projects without strict mode',
  aspect: 'maintainability',
  severity: 'medium',
  uses: [tsconfig.id],
  edits: ['**/*'],
  brief:
    'Enable `"strict": true` in tsconfig.json and fix the type errors it reveals without changing behavior. If that is too large, enable it and add the narrowest per-line suppressions with a TODO.',
  detect: (input) => {
    const config = outputOf(input, tsconfig);
    if (!config || config.strict !== false) return [];
    const location = { path: config.path, startLine: 1 };
    const spec = {
      target: { kind: 'file', id: config.path },
      location,
      message: 'strict mode is off',
      key: [config.path],
      fixable: 'agent' as const,
    };
    return [signalOf(strictOff, 'types', spec)];
  },
};

export const types: Module = {
  id: 'types',
  summary: 'Type safety: escapes from the type checker and strict compiler settings',
  appliesTo: (facts) =>
    facts.languages.some((language) => ['typescript', 'python'].includes(language)),
  providers: [sourceFiles, tsconfig],
  rules: [typeEscapes, strictOff],
};

function escapesIn(files: SourceFile[]) {
  return files
    .filter(
      (file) => typed.some((extension) => file.path.endsWith(extension)) && !isTestFile(file.path),
    )
    .map((file) => {
      const escape = file.path.endsWith('.py') ? pythonEscape : typescriptEscape;
      const hits = file.lines.flatMap((line, index) =>
        escape.test(line.replaceAll(strings, '""')) ? [index + 1] : [],
      );
      return { path: file.path, count: hits.length, firstLine: hits[0] ?? 1 };
    })
    .filter((file) => file.count > 0);
}
