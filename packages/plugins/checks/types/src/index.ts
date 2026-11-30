import {
  outputOf,
  signalOf,
  type Ecosystem,
  type Module,
  type Plugin,
  type Rule,
  type TypeEscapeSpec,
} from '@tolva/core';
import { isTestFile, sourceFiles, type SourceFile } from '@tolva/plugin';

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
      escapesIn(outputOf(input, sourceFiles), input.ecosystems).reduce(
        (sum, file) => sum + file.count,
        0,
      ),
  },
  detect: (input) =>
    escapesIn(outputOf(input, sourceFiles), input.ecosystems)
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

/** Type safety; the ecosystems bring the escapes it counts and their compiler settings rules. */
export const types: Module = {
  id: 'types',
  summary: 'Type safety: escapes from the type checker and strict compiler settings',
  appliesTo: (facts, ecosystems = []) =>
    escapeSpecs(ecosystems).some((spec) => facts.languages.includes(spec.language)),
  providers: [sourceFiles],
  rules: [typeEscapes],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-types', modules: [types] };

export default plugin;

function escapeSpecs(ecosystems: readonly Ecosystem[]): TypeEscapeSpec[] {
  return ecosystems.flatMap((ecosystem) => ecosystem.typeEscapes ?? []);
}

function escapesIn(files: SourceFile[], ecosystems: readonly Ecosystem[]) {
  const specs = escapeSpecs(ecosystems);
  return files
    .filter((file) => !isTestFile(file.path))
    .flatMap((file) => {
      const spec = specs.find((each) => each.extensions.some((e) => file.path.endsWith(`.${e}`)));
      return spec ? [countIn(file, spec)] : [];
    })
    .filter((file) => file.count > 0);
}

function countIn(file: SourceFile, spec: TypeEscapeSpec) {
  const hits = file.lines.flatMap((line, index) => (escapes(line, spec) ? [index + 1] : []));
  return { path: file.path, count: hits.length, firstLine: hits[0] ?? 1 };
}

function escapes(line: string, spec: TypeEscapeSpec): boolean {
  const text = line.replaceAll(strings, '""');
  const trimmed = text.trimStart();
  const inComment =
    trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith(spec.comment);
  const code = inComment ? '' : (text.split(spec.comment)[0] ?? '');
  return spec.directive.test(text) || spec.code.test(code);
}
