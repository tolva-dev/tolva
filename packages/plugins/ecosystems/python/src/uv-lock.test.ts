import { describe, expect, it } from 'vitest';
import { uvDeclared, uvPackages } from './uv-lock.ts';

const lock = `version = 1
requires-python = ">=3.12"

[[package]]
name = "anyio"
version = "4.6.2"
source = { registry = "https://pypi.org/simple" }
dependencies = [
    { name = "idna" },
    { name = "sniffio" },
]
sdist = { url = "https://files.pythonhosted.org/anyio.tar.gz", hash = "sha256:00", size = 1 }

[[package]]
name = "demo"
version = "0.1.0"
source = { editable = "." }
dependencies = [
    { name = "anyio" },
    { name = "lib" },
    { name = "numpy", version = "2.1.0", source = { registry = "https://pypi.org/simple" }, marker = "python_full_version >= '3.12'" },
]

[package.optional-dependencies]
cli = [
    { name = "click" },
]

[package.dev-dependencies]
dev = [
    { name = "pytest" },
]

[package.metadata]
requires-dist = [{ name = "anyio", specifier = ">=4" }, { name = "requests", specifier = ">=2" }]

[[package]]
name = "lib"
version = "0.2.0"
source = { editable = "packages/lib" }
dependencies = [
    { name = "idna" },
]

[[package]]
name = "click"
version = "8.1.7"
source = { registry = "https://pypi.org/simple" }

[[package]]
name = "idna"
version = "3.10"
source = { registry = "https://pypi.org/simple" }

[[package]]
name = "numpy"
version = "1.26.4"
source = { registry = "https://pypi.org/simple" }

[[package]]
name = "numpy"
version = "2.1.0"
source = { registry = "https://pypi.org/simple" }

[[package]]
name = "pytest"
version = "8.3.3"
source = { registry = "https://pypi.org/simple" }

[[package]]
name = "sniffio"
version = "1.3.1"
source = { registry = "https://pypi.org/simple" }
`;

describe('uvPackages', () => {
  it('lists every locked package with its version', () => {
    expect(uvPackages(lock).map(({ name, version }) => `${name}@${version}`)).toEqual([
      'anyio@4.6.2',
      'demo@0.1.0',
      'lib@0.2.0',
      'click@8.1.7',
      'idna@3.10',
      'numpy@1.26.4',
      'numpy@2.1.0',
      'pytest@8.3.3',
      'sniffio@1.3.1',
    ]);
  });
});

describe('uvDeclared', () => {
  it('reads the dependencies, groups and extras of the workspace members', () => {
    expect(uvDeclared(lock)).toEqual({
      direct: [
        { name: 'anyio', version: '4.6.2' },
        { name: 'click', version: '8.1.7' },
        { name: 'idna', version: '3.10' },
        { name: 'numpy', version: '2.1.0' },
        { name: 'pytest', version: '8.3.3' },
      ],
      workspace: ['demo', 'lib'],
    });
  });

  it('declares nothing without a local member', () => {
    expect(uvDeclared('version = 1\n')).toEqual({ direct: [], workspace: [] });
  });
});
