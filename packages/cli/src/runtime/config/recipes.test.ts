import { describe, expect, it } from 'vitest';
import { fakeIo } from '../cli/io.fixtures.ts';
import { loadConfig, parseRepoConfig } from './config.ts';
import { guidancePaths } from './recipes.ts';

const repoRecipes = (yaml: string) => parseRepoConfig(`recipes:\n${yaml}`, 'config.yml');

describe('recipes in the repository config', () => {
  it('reads guidance, agents, attempts, budget, and the diff limit per work type', () => {
    const { value, issues } = repoRecipes(
      [
        '  bug-fix:',
        '    guidance: .tolva/recipes/bug-fix.md',
        '    agents: { reproduce-bug: { agent: codex, model: o4 } }',
        '    attempts: { implement-plan: { bestOf: 2 }, review: { panel: [claude, { agent: codex }] } }',
        '    budget: { calls: 6, costUsd: 3 }',
        '    diffLines: 200',
      ].join('\n'),
    );
    expect(issues).toEqual([]);
    expect(value?.recipes?.['bug-fix']).toMatchObject({
      attempts: { 'implement-plan': { bestOf: 2 } },
      diffLines: 200,
    });
    expect(guidancePaths(value?.recipes)).toEqual({ 'bug-fix': '.tolva/recipes/bug-fix.md' });
  });

  it.each([
    ['a guidance file outside .tolva/', '  bug-fix: { guidance: docs/x.md }'],
    ['a guidance path that leaves .tolva/', '  bug-fix: { guidance: .tolva/../x.md }'],
    ['two strategies at once', '  bug-fix: { attempts: { review: { retry: 1, bestOf: 2 } } }'],
    ['a best-of of one', '  bug-fix: { attempts: { review: { bestOf: 1 } } }'],
    ['a panel of one', '  bug-fix: { attempts: { review: { panel: [claude] } } }'],
    ['an unknown setting', '  bug-fix: { steps: [] }'],
    ['a negative budget', '  bug-fix: { budget: { calls: -1 } }'],
    ['a zero diff limit', '  bug-fix: { diffLines: 0 }'],
  ])('refuses %s', (_, yaml) => {
    expect(repoRecipes(yaml).issues).toHaveLength(1);
  });
});

describe('recipes in the owner config', () => {
  it('takes guidance as text', async () => {
    const owner = 'recipes:\n  refactor: { guidance: Keep public names., diffLines: 300 }\n';
    const config = await loadConfig(fakeIo({ '/home/user/.config/tolva/config.yml': owner }));
    expect(config.issues).toEqual([]);
    expect(config.owner?.recipes?.refactor).toEqual({
      guidance: 'Keep public names.',
      diffLines: 300,
    });
  });
});
