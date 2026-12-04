import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { sbomCommand } from './index.ts';

const listing = JSON.stringify({
  MIT: [{ name: '@scope/a', versions: ['1.0.0', '2.0.0'] }],
  Unknown: [{ name: 'b', versions: ['3.0.0'] }],
});
const cargo = JSON.stringify({
  packages: [{ name: 'serde', version: '1.0.0', license: 'MIT/Apache-2.0', source: 'registry+x' }],
  workspace_members: ['path+file:///work#app@0.1.0'],
  version: 1,
});
const pip = JSON.stringify({
  pip_version: '26.3',
  installed: [{ metadata: { name: 'Attrs', version: '26.1.0', license_expression: 'MIT' } }],
});
const go = JSON.stringify({
  modules: [{ Path: 'golang.org/x/text', Version: 'v0.44.0', Dir: '/mod/x@v0.44.0' }],
  licenseFiles: [
    { File: '/mod/x@v0.44.0/LICENSE', Text: 'Licensed under the Apache License, Version 2.0' },
  ],
});
const gems = [
  '--- !ruby/object:Gem::Specification',
  'name: rack',
  'version: !ruby/object:Gem::Version',
  '  version: 3.2.9',
  'licenses:',
  '- MIT',
].join('\n');
const files: Record<string, string> = {
  '/work/reports/licenses.json': listing,
  '/work/cargo.json': cargo,
  '/work/pip.json': pip,
  '/work/go.json': go,
  '/work/gems.yml': gems,
  '/work/notes.txt': 'not json',
};
const read = async (path: string) => files[path] ?? '';
const commands = [sbomCommand(read)];

describe('quality:sbom', () => {
  it('prints a pnpm license listing as CycloneDX JSON', async () => {
    const io = fakeIo();
    expect(await run(['quality:sbom', 'reports/licenses.json'], commands as never, io)).toBe(0);
    const sbom = JSON.parse(io.out[0] ?? '') as {
      bomFormat: string;
      components: { purl: string; licenses: unknown[] }[];
    };
    expect(sbom.bomFormat).toBe('CycloneDX');
    expect(sbom.components.map(({ purl, licenses }) => [purl, licenses.length])).toEqual([
      ['pkg:npm/%40scope/a@1.0.0', 1],
      ['pkg:npm/%40scope/a@2.0.0', 1],
      ['pkg:npm/b@3.0.0', 0],
    ]);
  });

  it('reports what it read as JSON', async () => {
    const io = fakeIo();
    await run(['quality:sbom', 'reports/licenses.json', '--json'], commands as never, io);
    expect(JSON.parse(io.out[0] ?? '').result).toEqual({
      from: 'pnpm-licenses',
      components: 3,
      licensed: 2,
    });
  });

  it.each([
    ['cargo.json', 'cargo-metadata', 'pkg:cargo/serde@1.0.0', 'MIT OR Apache-2.0'],
    ['pip.json', 'pip-inspect', 'pkg:pypi/attrs@26.1.0', { license: { id: 'MIT' } }],
    [
      'go.json',
      'go-module-licenses',
      'pkg:golang/golang.org/x/text@v0.44.0',
      { license: { id: 'Apache-2.0' } },
    ],
    ['gems.yml', 'gem-metadata', 'pkg:gem/rack@3.2.9', { license: { id: 'MIT' } }],
  ])('converts %s, read as %s', async (path, from, purl, license) => {
    const io = fakeIo();
    await run(['quality:sbom', path, '--json'], commands as never, io);
    expect(JSON.parse(io.out[0] ?? '').result).toEqual({ from, components: 1, licensed: 1 });
    const text = await runText(['quality:sbom', path]);
    const [component] = (JSON.parse(text) as { components: Record<string, unknown>[] }).components;
    expect(component?.purl).toBe(purl);
    expect(component?.licenses).toEqual([
      typeof license === 'string' ? { expression: license } : license,
    ]);
  });

  it('fails on a file in no SBOM format', async () => {
    const io = fakeIo();
    expect(await run(['quality:sbom', 'notes.txt'], commands as never, io)).toBe(2);
    expect(io.err.join('\n')).toContain('notes.txt is not in a format tolva can convert');
  });
});

describe('quality:sbom from disk', () => {
  it('reads the listing from the working directory', async () => {
    const root = await temporaryDirectory('tolva-sbom-');
    await writeFiles(root, { 'licenses.json': listing });
    const io = fakeIo({}, { cwd: root });
    await run(['quality:sbom', 'licenses.json', '--json'], [sbomCommand()] as never, io);
    expect(JSON.parse(io.out[0] ?? '').result).toMatchObject({ components: 3, licensed: 2 });
  });

  it('summarizes what it converted', () => {
    const result = { from: 'pnpm-licenses', components: 3, licensed: 2 };
    expect(sbomCommand(read).render(result)).toBe(
      '3 components from pnpm-licenses, 2 with a license',
    );
  });
});

async function runText(argv: string[]): Promise<string> {
  const io = fakeIo();
  await run(argv, commands as never, io);
  return io.out[0] ?? '';
}
