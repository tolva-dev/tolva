import { agentKindNames, pluginIssues } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import plugin, { taskKinds, workTypes } from './index.ts';

describe('built-in recipes plugin', () => {
  it('is a valid plugin', () => {
    expect(pluginIssues(plugin)).toEqual([]);
  });

  it('has a task kind for every kind of the agent contract', () => {
    expect(taskKinds.map((kind) => kind.id)).toEqual(agentKindNames);
    expect(taskKinds.find((kind) => kind.id === 'reproduce-bug')).toMatchObject({ mode: 'edit' });
  });

  it('names only registered task kinds and work types, each work type in one recipe', () => {
    const recipes = plugin.recipes ?? [];
    const kinds = recipes.flatMap((recipe) =>
      recipe.steps.flatMap((step) => (step.type === 'agent' ? [step.taskKind] : [])),
    );
    expect(kinds.every((kind) => agentKindNames.includes(kind as never))).toBe(true);
    const named = recipes.flatMap((recipe) => recipe.workTypes);
    expect([...named].sort()).toEqual(workTypes.map((type) => type.id).sort());
  });
});
