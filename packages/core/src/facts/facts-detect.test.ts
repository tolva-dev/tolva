import { describe, expect, it } from 'vitest';
import { detectFacts } from './facts-detect.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { Ecosystem } from '../contracts/plugin.ts';

const toy: Ecosystem = {
  id: 'toy',
  markers: [
    { file: 'toy.json', fact: 'languages', value: 'toy' },
    { glob: '**/*.toyproj', fact: 'languages', value: 'toy' },
    { file: 'toy.lock', fact: 'packageManagers', value: 'toypm' },
    { file: 'toy.config', fact: 'testRunners', value: 'toytest' },
  ],
};

const ciMarker = (id: string, file: string) => ({
  id,
  detect: async (fs: FileSystem) => (await fs.read(file)) !== undefined,
});

describe('detectFacts', () => {
  it("detects the ecosystems' markers and the CI providers that detect themselves", async () => {
    const fs = memoryFs({
      'toy.json': '{}',
      'toy.lock': '',
      'toy.config': '',
      'deploy/Dockerfile': '',
      'b.ci': '',
      'a.ci': '',
    });
    const ci = [ciMarker('b', 'b.ci'), ciMarker('c', 'c.ci'), ciMarker('a', 'a.ci')];
    expect(await detectFacts(fs, { ecosystems: [toy], ci })).toEqual({
      languages: ['toy'],
      packageManagers: ['toypm'],
      testRunners: ['toytest'],
      ci: ['b', 'a'],
    });
  });

  it('detects glob markers anywhere in the tree', async () => {
    const fs = memoryFs({ 'src/a/b.toyproj': '' });
    expect((await detectFacts(fs, { ecosystems: [toy] })).languages).toEqual(['toy']);
  });

  it('returns empty facts for an empty repository', async () => {
    expect(await detectFacts(memoryFs({}), { ecosystems: [toy] })).toEqual({
      languages: [],
      packageManagers: [],
      testRunners: [],
      ci: [],
    });
  });
});

describe('detectFacts with first-line markers', () => {
  const scripted: Ecosystem = {
    id: 'scripted',
    markers: [
      { glob: 'bin/*', fact: 'languages', value: 'toy', firstLine: /^#!.*toy$/ },
      { file: 'run', fact: 'testRunners', value: 'toytest', firstLine: /^#!.*toy$/ },
    ],
  };
  const detect = async (files: Record<string, string>) =>
    detectFacts(memoryFs(files), { ecosystems: [scripted] });

  it.each([
    [{ 'bin/a': 'echo\n', 'bin/b': '#!/usr/bin/env toy\nrun\n' }, ['toy'], []],
    [{ 'bin/a': 'echo #!/usr/bin/env toy\n', run: '#!/bin/toy' }, [], ['toytest']],
    [{ 'bin/a': '', run: '#!/bin/sh\n' }, [], []],
  ])('counts a file only when its first line matches (%o)', async (files, languages, runners) => {
    expect(await detect(files)).toMatchObject({ languages, testRunners: runners });
  });

  it('reads at most 200 files of a glob', async () => {
    const files = Object.fromEntries(
      Array.from({ length: 201 }, (_, i) => [`bin/${String(i).padStart(3, '0')}`, '']),
    );
    expect((await detect({ ...files, 'bin/200': '#!/bin/toy' })).languages).toEqual([]);
  });
});

describe('fingerprint', () => {
  it('is stable, short, and sensitive to every part', () => {
    expect(fingerprint('a', 'b')).toBe(fingerprint('a', 'b'));
    expect(fingerprint('a', 'b')).toHaveLength(16);
    expect(fingerprint('ab')).not.toBe(fingerprint('a', 'b'));
  });
});
