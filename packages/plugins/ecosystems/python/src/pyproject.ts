import { keysOf, normalizedName, quotedValues, requirementName, sections } from './toml-lines.ts';

/** What a pyproject.toml declares: its own name and its dependencies' names, normalized. */
export interface PyprojectDeclared {
  name: string | undefined;
  dependencies: Set<string>;
}

/**
 * The dependencies of PEP 621 (`[project]` dependencies, optional dependencies), PEP 735
 * (`[dependency-groups]`) and Poetry's own tables (`[tool.poetry.*dependencies]`).
 */
export function pyprojectDeclared(text: string): PyprojectDeclared {
  const all = sections(text);
  const names = all.flatMap(({ header, lines }) => namesIn(header, lines));
  const named = all.find(({ header }) => header === 'project' || header === 'tool.poetry');
  const name = named?.lines.map((line) => /^name\s*=\s*"([^"]+)"/.exec(line)?.[1]).find(Boolean);
  return {
    name: name === undefined ? undefined : normalizedName(name),
    dependencies: new Set(names.filter((each) => each !== 'python').map(normalizedName)),
  };
}

const poetryTables = /^tool\.poetry\.(?:(?:dev-)?dependencies|group\.[^.]+\.dependencies)$/;

function namesIn(header: string, lines: string[]): string[] {
  if (poetryTables.test(header)) return keysOf(lines);
  if (header === 'project') return requirements(arrayOf(lines, 'dependencies'));
  if (header === 'project.optional-dependencies' || header === 'dependency-groups')
    return requirements(quotedValues(lines.join('\n')));
  return [];
}

function requirements(values: string[]): string[] {
  return values.flatMap((each) => requirementName(each) ?? []);
}

/** The strings of the array `key = [...]` among `lines`, which may span several lines. */
function arrayOf(lines: string[], key: string): string[] {
  const start = lines.findIndex((line) => new RegExp(`^${key}\\s*=\\s*\\[`).test(line));
  if (start === -1) return [];
  const end = lines.findIndex((line, index) => index >= start && /\]\s*(#.*)?$/.test(line));
  const text = lines.slice(start, end === -1 ? undefined : end + 1).join('\n');
  return quotedValues(text.slice(text.indexOf('[')));
}
