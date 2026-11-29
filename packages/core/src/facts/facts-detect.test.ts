import { describe, expect, it } from 'vitest';
import { detectFacts } from './facts-detect.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import type { FileSystem } from '../contracts/filesystem.ts';

const ciMarker = (id: string, file: string) => ({
  id,
  detect: async (fs: FileSystem) => (await fs.read(file)) !== undefined,
});

describe('detectFacts', () => {
  it('detects languages, package managers, test runners, and CI from marker files', async () => {
    const fs = memoryFs({
      'package.json': '{}',
      'tsconfig.json': '{}',
      'pnpm-lock.yaml': '',
      'vitest.config.ts': '',
      'b.ci': '',
      'a.ci': '',
    });
    const ci = [ciMarker('b', 'b.ci'), ciMarker('c', 'c.ci'), ciMarker('a', 'a.ci')];
    expect(await detectFacts(fs, ci)).toEqual({
      languages: ['javascript', 'typescript'],
      packageManagers: ['pnpm'],
      testRunners: ['vitest'],
      ci: ['b', 'a'],
    });
  });

  it('detects TypeScript in a monorepo without a root tsconfig.json', async () => {
    const fs = memoryFs({ 'tsconfig.base.json': '{}', 'packages/cli/tsconfig.json': '{}' });
    expect((await detectFacts(fs)).languages).toEqual(['typescript']);
  });

  it('detects Python, Go, Maven, PHP, .NET, and Docker package managers', async () => {
    const fs = memoryFs({
      'requirements.txt': '',
      'uv.lock': '',
      'go.mod': '',
      'pom.xml': '',
      'composer.json': '{}',
      'src/App/App.csproj': '',
      'deploy/Dockerfile': '',
    });
    expect(await detectFacts(fs)).toMatchObject({
      languages: ['go', 'jvm', 'php', 'python', 'csharp'],
      packageManagers: ['gomod', 'maven', 'composer', 'pip', 'uv', 'nuget', 'docker'],
    });
  });

  it('returns empty facts for an empty repository', async () => {
    expect(await detectFacts(memoryFs({}))).toEqual({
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
