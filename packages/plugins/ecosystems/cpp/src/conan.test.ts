import { sha256 } from '@tolva/plugin';
import { recordedTools, zipOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { conanReferences, conanUpdates } from './conan-updates.ts';
import {
  conanfilePy,
  fmtConandata,
  fmtConfig,
  fmtUrls,
  toolRequiresConanfile,
} from './conan.fixtures.ts';

const text = (value: string) => new TextEncoder().encode(value);
const update = {
  ecosystem: 'conan',
  name: 'fmt',
  from: '12.2.0',
  to: '12.2.1',
  path: 'conanfile.txt',
};
const release = (version: string) =>
  `https://github.com/fmtlib/fmt/releases/download/${version}/fmt-${version}.zip`;
const archives = {
  '12.2.0': zipOf({ 'fmt-12.2.0/include/fmt/core.h': '// 0\n' }),
  '12.2.1': zipOf({ 'fmt-12.2.1/include/fmt/core.h': '// 1\n' }),
};

describe('conanUpdates.read', () => {
  it('reads references in conanfile.txt, conanfile.py, and lockfiles', () => {
    expect(conanReferences(toolRequiresConanfile)).toEqual([
      ['zlib', '1.3.1'],
      ['cmake', '3.27.9'],
    ]);
    expect(conanReferences(conanfilePy)).toEqual([
      ['zlib', '1.3.1'],
      ['cmake', '3.27.9'],
    ]);
    expect(conanReferences('{"requires": ["zlib/1.3.1#f52e03ae%1708593606.497"]}')).toEqual([
      ['zlib', '1.3.1'],
    ]);
    expect(conanReferences('[options]\nzlib/*:shared=True\nboost/[>=1.80 <2]\n')).toEqual([]);
  });

  it('pairs the references of the whole files, else of the changed lines', () => {
    const head = toolRequiresConanfile.replace('zlib/1.3.1', 'zlib/1.3.2');
    const file = {
      path: 'conanfile.txt',
      added: [],
      removed: [],
      base: toolRequiresConanfile,
      head,
    };
    expect(conanUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['zlib', '1.3.1', '1.3.2'],
    ]);
    const hunks = {
      path: 'app/conanfile.py',
      removed: ['self.requires("fmt/12.2.0")'],
      added: ['self.requires("fmt/12.2.1")'],
    };
    expect(conanUpdates.read(hunks).map(({ name, to }) => [name, to])).toEqual([['fmt', '12.2.1']]);
    expect(conanUpdates.read({ ...file, path: 'CMakeLists.txt' })).toEqual([]);
  });
});

describe('conanUpdates.upstream', () => {
  const recipe = (conandata: string) => ({
    [fmtUrls.config]: text(fmtConfig),
    [fmtUrls.conandata]: text(conandata),
    [release('12.2.0')]: archives['12.2.0'],
    [release('12.2.1')]: archives['12.2.1'],
  });

  it('diffs the source archives the recipe lists, checked against their digests', async () => {
    const conandata = fmtConandata
      .replace(
        'a2f4a8d51178f954e4c339007f77edd76ba0cb2e36f87a48e5a5403d9be5878f',
        sha256(archives['12.2.0']),
      )
      .replace(
        '870a49acec5bcdab236aeea834ebd7f0b8548a7d8cea33c996b6873a37f2d50c',
        sha256(archives['12.2.1']),
      );
    const facts = await conanUpdates.upstream(update, recordedTools(recipe(conandata)));
    expect(facts.diff).toContain('+++ b/include/fmt/core.h');
    expect(facts.diff).toContain('-// 0\n+// 1');
    expect(facts.findings).toEqual([]);
  });

  it('flags archives whose digests differ from the recipe', async () => {
    const facts = await conanUpdates.upstream(update, recordedTools(recipe(fmtConandata)));
    expect(facts.findings.map(({ path }) => path)).toEqual([
      'upstream:fmt/fmt-12.2.0.zip',
      'upstream:fmt/fmt-12.2.1.zip',
    ]);
  });

  it('reports a version the recipe does not list', async () => {
    const facts = await conanUpdates.upstream(
      { ...update, to: '99.0.0' },
      recordedTools(recipe(fmtConandata)),
    );
    expect(facts.diff).toBe('ConanCenter lookup failed: no recipe for version 99.0.0');
  });
});
