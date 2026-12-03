import { describe, expect, it } from 'vitest';
import { edgeMarkers, poetryEnvironment, uvEnvironment } from './environments.ts';

describe('uvEnvironment', () => {
  const edges = edgeMarkers(`dependencies = [
    { name = "numpy", version = "1.26.4", source = { registry = "x" }, marker = "python_full_version < '3.12'" },
    { name = "numpy", version = "2.1.0", source = { registry = "x" }, marker = "python_full_version >= '3.12'" },
    { name = "numpy", version = "2.1.0", source = { registry = "x" }, marker = "sys_platform == 'linux'" },
    { name = "idna", version = "3.10", source = { registry = "x" }, marker = "python_full_version < '3.12'" },
    { name = "idna", version = "3.10", source = { registry = "x" } },
]`);

  it.each([
    [
      ['resolution-markers = [', `    "python_full_version < '3.12'",`, ']'],
      'numpy 2.1.0',
      "python_full_version < '3.12'",
    ],
    [[`resolution-markers = ["a", "b"]`], 'numpy 2.1.0', '(a) or (b)'],
    [[], 'numpy 1.26.4', "python_full_version < '3.12'"],
    [[], 'numpy 2.1.0', "(python_full_version >= '3.12') or (sys_platform == 'linux')"],
    [[], 'idna 3.10', undefined],
    [[], 'anyio 4.6.2', undefined],
  ])('reads %j of %s', (head, key, environment) => {
    expect(uvEnvironment(head, key, edges)).toBe(environment);
  });
});

describe('poetryEnvironment', () => {
  it.each([
    [
      ['markers = "python_version < \\"3.10\\""', 'python-versions = ">=3.8"'],
      'python_version < "3.10"',
    ],
    [['markers = {main = "extra == \\"docs\\""}'], '{main = "extra == \\"docs\\""}'],
    [['python-versions = ">=3.8"'], '>=3.8'],
    [['name = "idna"'], undefined],
  ])('reads %j', (head, environment) => {
    expect(poetryEnvironment({ head, subtables: new Map() })).toBe(environment);
  });
});
