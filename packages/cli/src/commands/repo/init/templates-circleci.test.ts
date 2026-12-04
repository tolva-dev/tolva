import type { RepoFacts } from '@tolva/core';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { renderWorkflow } from './workflow.ts';

const pins = new Map([['tolva-dev/tolva', `tolva-dev/tolva@${'2'.repeat(40)} # v0.1.0`]]);

const facts = (overrides: Partial<RepoFacts>): RepoFacts => ({
  languages: [],
  packageManagers: [],
  testRunners: [],
  ci: ['circleci'],
  ...overrides,
});

async function circleci(files: Record<string, string>, repoFacts: RepoFacts) {
  const workflow = builtins.ci.find((provider) => provider.id === 'circleci')?.workflow;
  if (!workflow) throw new Error('circleci has no workflow');
  const inputs = { defaultBranch: 'main', fs: memoryFs(files), facts: repoFacts, pins };
  return renderWorkflow(workflow, { ...inputs, ecosystems: builtins.ecosystems });
}

type Config = { jobs: Record<string, { steps: unknown[] }>; workflows: unknown };

describe('the CircleCI workflow', () => {
  it.each([
    ['pnpm', { 'package.json': '{"devDependencies":{"vitest":"5"}}' }, ['javascript'], 'pnpm'],
    ['gomod', { 'go.mod': 'module x\n' }, [], 'gomod'],
    ['uv', { 'pyproject.toml': '[dependency-groups]\ndev = ["pytest"]\n' }, ['python'], 'uv'],
  ])(
    'tests a %s project in its runtime image without actions',
    async (name, files, languages, pm) => {
      const text = await circleci(files, facts({ languages, packageManagers: [pm] }));
      const config = parse(text) as Config;
      expect(Object.keys(config.jobs)).toEqual(['test', 'measure', 'verify', 'record']);
      expect(text).not.toMatch(/uses:|\$\{\{|orbs:/);
      await expect(text).toMatchFileSnapshot(`__snapshots__/circleci-${name}.yml`);
    },
  );

  it('measures, verifies, and records when no recipe applies', async () => {
    const config = parse(await circleci({}, facts({}))) as Config;
    expect(Object.keys(config.jobs)).toEqual(['measure', 'verify', 'record']);
  });
});
