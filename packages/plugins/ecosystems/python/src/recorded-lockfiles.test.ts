import { readFileSync } from 'node:fs';
import type { DeclaredPackages, Locked } from '@tolva/plugin';
import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { poetryDeclared, poetryPackages } from './poetry-lock.ts';
import { uvDeclared, uvPackages } from './uv-lock.ts';

const recorded = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');
const richUv = recorded('./rich-uv.fixture.lock');
const datadogPoetry = recorded('./datadog-poetry.fixture.lock');
const datadogPyproject = recorded('./datadog-pyproject.fixture.toml');

describe('uv.lock of Textualize/rich', () => {
  const packages = uvPackages(richUv);
  const declared = uvDeclared(richUv);

  it('reads the dependencies and groups of the rich member as direct', () => {
    expect(declared.workspace).toEqual(['rich']);
    expect(keys(declared.direct)).toEqual([
      ...['attrs@26.1.0', 'black@26.10.1', 'ipywidgets@8.1.9', 'markdown-it-py@4.2.0'],
      ...['mypy@2.4.1', 'pre-commit@4.6.2', 'pre-commit@4.7.0', 'pygments@2.21.0'],
      ...['pytest@9.2.0', 'pytest-cov@7.1.0', 'typing-extensions@4.16.0'],
    ]);
  });

  it('leaves the rest of the 58 packages transitive', () => {
    expect(packages).toHaveLength(58);
    expect(transitive(packages, declared)).toHaveLength(46);
  });

  it('locks the versions it splits by python version for different environments', () => {
    expect(split(packages)).toEqual([
      ['coverage', ['7.16.2', '7.17.2']],
      ['filelock', ['4.1.0', '4.2.9']],
      ['ipython', ['8.39.0', '9.18.1']],
      ['platformdirs', ['4.12.4', '4.14.5']],
      ['pre-commit', ['4.6.2', '4.7.0']],
    ]);
    expect(environmentsOf(packages, 'coverage')).toEqual([
      "python_full_version < '3.11'",
      "(python_full_version >= '3.11' and python_full_version < '3.15') or (python_full_version >= '3.15')",
    ]);
  });
});

describe('poetry.lock of DataDog/datadog-lambda-python', () => {
  const packages = poetryPackages(datadogPoetry);

  it('matches the dependencies pyproject.toml declares to the locked packages', async () => {
    const declared = await poetryDeclared(
      datadogPoetry,
      memoryFs({ 'pyproject.toml': datadogPyproject }),
    );
    expect([...new Set(declared.direct.map(({ name }) => name))].toSorted()).toEqual([
      ...['botocore', 'datadog', 'ddtrace', 'flake8', 'pytest', 'pytest-benchmark'],
      ...['requests', 'ujson', 'urllib3', 'wrapt'],
    ]);
    expect(declared.workspace).toEqual([]);
    expect(transitive(packages, declared)).toHaveLength(25);
  });

  it('locks the versions it splits by markers for different environments', () => {
    expect(split(packages).map(([name]) => name)).toEqual([
      ...['bytecode', 'ddtrace', 'pytest', 'requests', 'ujson', 'urllib3'],
    ]);
    expect(environmentsOf(packages, 'ujson')).toEqual([
      'python_version < "3.10"',
      'python_version >= "3.10"',
    ]);
  });
});

function keys(packages: Locked[]): string[] {
  return packages.map(({ name, version }) => `${name}@${version}`);
}

/** As `deps/transitive` counts: neither declared directly nor the repository's own. */
function transitive(packages: Locked[], declared: DeclaredPackages): Locked[] {
  const direct = new Set(keys(declared.direct));
  const own = new Set(declared.workspace);
  return packages.filter((each) => !direct.has(keys([each])[0] ?? '') && !own.has(each.name));
}

/** The packages locked at several versions, each version for its own environment. */
function split(packages: Locked[]): [string, string[]][] {
  const groups = Map.groupBy(packages, ({ name }) => name);
  return [...groups]
    .filter(([, group]) => group.length > 1)
    .filter(([, group]) => new Set(group.map((each) => each.environment)).size === group.length)
    .map(([name, group]): [string, string[]] => [name, group.map(({ version }) => version)])
    .toSorted(([a], [b]) => a.localeCompare(b));
}

function environmentsOf(packages: Locked[], name: string): (string | undefined)[] {
  return packages.filter((each) => each.name === name).map(({ environment }) => environment);
}
