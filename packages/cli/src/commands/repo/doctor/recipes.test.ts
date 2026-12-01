import { describe, expect, it } from 'vitest';
import type { Config } from '../../../runtime/config/config.ts';
import { recipeWarnings } from './recipes.ts';

const known = {
  workTypes: [{ id: 'bug-fix', summary: '' }],
  taskKinds: [{ id: 'reproduce-bug' }],
} as never;

const config = (repo: object, owner?: object) =>
  ({ repo: { recipes: repo }, owner: owner && { recipes: owner }, issues: [] }) as Config;

describe('recipeWarnings', () => {
  it('is empty when every work type and task kind is registered', () => {
    const repo = { 'bug-fix': { agents: { 'reproduce-bug': { agent: 'codex' } } } };
    expect(recipeWarnings(config(repo), known)).toEqual([]);
  });

  it('warns about an unknown work type in either config', () => {
    const warnings = recipeWarnings(config({ bugfix: {} }, { chore: { diffLines: 5 } }), known);
    expect(warnings.map((check) => check.detail)).toEqual([
      'repository config: recipes.bugfix names an unknown work type',
      'owner config: recipes.chore names an unknown work type',
    ]);
    expect(warnings[0]).toMatchObject({ status: 'warning', fix: 'Use one of: bug-fix' });
  });

  it('warns once about each unknown task kind', () => {
    const repo = {
      'bug-fix': {
        agents: { reproduce: { agent: 'codex' } },
        attempts: { reproduce: { retry: 1 } },
      },
    };
    expect(recipeWarnings(config(repo), known).map((check) => check.detail)).toEqual([
      'repository config: recipes.bug-fix names an unknown task kind reproduce',
    ]);
  });
});
