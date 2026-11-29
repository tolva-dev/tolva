import { describe, expect, it } from 'vitest';
import { detectFacts } from './facts-detect.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';

describe('detectFacts', () => {
  it('detects languages, package managers, test runners, and CI from marker files', async () => {
    const fs = memoryFs({
      'package.json': '{}',
      'tsconfig.json': '{}',
      'pnpm-lock.yaml': '',
      'vitest.config.ts': '',
      '.github/workflows/ci.yml': '',
      '.circleci/config.yml': '',
    });
    expect(await detectFacts(fs)).toEqual({
      languages: ['javascript', 'typescript'],
      packageManagers: ['pnpm'],
      testRunners: ['vitest'],
      ci: ['circleci', 'github-actions'],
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
