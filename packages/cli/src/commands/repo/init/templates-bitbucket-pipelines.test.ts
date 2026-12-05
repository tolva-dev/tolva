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
  ci: ['bitbucket-pipelines'],
  ...overrides,
});

function stepNames(text: string): string[] {
  const config = parse(text) as { definitions: { steps: { step: { name: string } }[] } };
  return config.definitions.steps.map(({ step }) => step.name);
}

async function bitbucketPipelines(files: Record<string, string>, repoFacts: RepoFacts) {
  const workflow = builtins.ci.find((provider) => provider.id === 'bitbucket-pipelines')?.workflow;
  if (!workflow) throw new Error('bitbucket-pipelines has no workflow');
  const inputs = { defaultBranch: 'main', fs: memoryFs(files), facts: repoFacts, pins };
  return renderWorkflow(workflow, { ...inputs, ecosystems: builtins.ecosystems });
}

describe('the Bitbucket Pipelines config', () => {
  it.each([
    ['pnpm', { 'package.json': '{"devDependencies":{"vitest":"5"}}' }, ['javascript'], 'pnpm'],
    ['gomod', { 'go.mod': 'module x\n' }, [], 'gomod'],
    ['uv', { 'pyproject.toml': '[dependency-groups]\ndev = ["pytest"]\n' }, ['python'], 'uv'],
  ])(
    'tests a %s project in its runtime image without actions',
    async (name, files, languages, pm) => {
      const text = await bitbucketPipelines(files, facts({ languages, packageManagers: [pm] }));
      expect(stepNames(text)).toEqual([
        'tolva-test',
        'tolva-measure',
        'tolva-verify',
        'tolva-record',
      ]);
      expect(text).not.toMatch(/uses:|\$\{\{|sudo /);
      await expect(text).toMatchFileSnapshot(`__snapshots__/bitbucket-pipelines-${name}.yml`);
    },
  );

  it('measures, verifies, and records when no recipe applies', async () => {
    const text = await bitbucketPipelines({}, facts({}));
    expect(stepNames(text)).toEqual(['tolva-measure', 'tolva-verify', 'tolva-record']);
  });
});
