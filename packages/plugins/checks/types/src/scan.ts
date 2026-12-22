import type { Ecosystem, TypeEscapeSpec } from '@tolva/core';
import { isTestFile, memoizeWeak, type SourceFile } from '@tolva/plugin';

/** One non-test file in a language with escapes: its escaping lines and its code lines. */
export interface ScannedFile {
  path: string;
  /** Lines with an escape, each once. */
  count: number;
  /** The first of them; 1 without any. */
  firstLine: number;
  /** Lines that are not blank and not only a comment; a line holding only a directive is one. */
  code: number;
}

const strings = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

/** The type checker escapes the ecosystems declare. */
export function escapeSpecs(ecosystems: readonly Ecosystem[]): TypeEscapeSpec[] {
  return ecosystems.flatMap((ecosystem) => ecosystem.typeEscapes ?? []);
}

/** Every non-test file whose extension one of the ecosystems' escape specs reads. */
export const scanFiles = memoizeWeak(scanEach);

function scanEach(files: SourceFile[], ecosystems: readonly Ecosystem[]): ScannedFile[] {
  const specs = escapeSpecs(ecosystems);
  return files
    .filter((file) => !isTestFile(file.path))
    .flatMap((file) => {
      const spec = specs.find((each) => each.extensions.some((e) => file.path.endsWith(`.${e}`)));
      return spec ? [scan(file, spec)] : [];
    });
}

function scan(file: SourceFile, spec: TypeEscapeSpec): ScannedFile {
  const lines = file.lines.map((line) => classify(line, spec));
  const hits = lines.flatMap((line, index) => (line.escapes ? [index + 1] : []));
  const code = lines.filter((line) => line.code || line.escapes).length;
  return { path: file.path, count: hits.length, firstLine: hits[0] ?? 1, code };
}

function classify(line: string, spec: TypeEscapeSpec) {
  const text = line.replaceAll(strings, '""');
  const trimmed = text.trimStart();
  const inComment =
    trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith(spec.comment);
  const code = inComment ? '' : (text.split(spec.comment)[0] ?? '');
  return { escapes: spec.directive.test(text) || spec.code.test(code), code: code.trim() !== '' };
}
