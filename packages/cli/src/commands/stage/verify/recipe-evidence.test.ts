import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { eventRecorder } from '../../../runtime/history/events.ts';
import { bugfix, single } from '../../../runtime/recipes/evidence/evidence.fixtures.ts';
import { recipeEvidenceAt } from './recipe-evidence.ts';
import { rerunRecipeGates } from './recipe-gates.ts';

vi.mock('./recipe-gates.ts', () => ({ rerunRecipeGates: vi.fn() }));

const recorded = 'a'.repeat(40);
const head = 'b'.repeat(40);
const pull = { repo: 'o/r', number: 5, origin: 'build' };

function contextWithRecipe() {
  const events = eventRecorder(undefined);
  const subject = { kind: 'pull' as const, number: 5 };
  events.record({
    repo: 'o/r',
    subject,
    version: recorded,
    kind: 'recipe/result',
    payload: bugfix,
  });
  return { events } as unknown as CommandContext;
}

const evidenceAt = (at: string) =>
  recipeEvidenceAt(contextWithRecipe(), pull, { head: at, base: 'c'.repeat(40) });

describe('recipeEvidenceAt', () => {
  it('keeps the recorded evidence when it is for the head', async () => {
    expect(await evidenceAt(recorded)).toEqual({ result: bugfix, commit: recorded });
    expect(rerunRecipeGates).not.toHaveBeenCalled();
  });

  it.each([
    [new Error('worktree add failed'), 'the gates could not run: worktree add failed'],
    ['disk full', 'the gates could not run: disk full'],
  ])('says why the gates could not run when they throw %s', async (error, notRerun) => {
    vi.mocked(rerunRecipeGates).mockRejectedValueOnce(error);
    expect(await evidenceAt(head)).toEqual({ result: bugfix, commit: recorded, notRerun });
  });

  it('records the gates run again on the head', async () => {
    vi.mocked(rerunRecipeGates).mockResolvedValueOnce({ result: single });
    const ctx = contextWithRecipe();
    const evidence = await recipeEvidenceAt(ctx, pull, { head, base: 'c'.repeat(40) });
    expect(evidence).toEqual({ result: single, commit: head });
    const [latest] = ctx.events.query({ repo: 'o/r', kind: 'recipe/result', limit: 1 });
    expect(latest?.version).toBe(head);
  });
});
