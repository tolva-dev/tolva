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
  it("detects the ecosystems' markers, Docker, and the CI providers that detect themselves", async () => {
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
      packageManagers: ['toypm', 'docker'],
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

describe('fingerprint', () => {
  it('is stable, short, and sensitive to every part', () => {
    expect(fingerprint('a', 'b')).toBe(fingerprint('a', 'b'));
    expect(fingerprint('a', 'b')).toHaveLength(16);
    expect(fingerprint('ab')).not.toBe(fingerprint('a', 'b'));
  });
});
