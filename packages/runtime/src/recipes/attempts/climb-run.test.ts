import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildTask } from '@tolva/agents';
import { defaultIntentRules, type EventDraft, type Recipe } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { editingAgent, editReply } from '../../edits/edits.fixtures.ts';
import { gitIn, writeFiles } from '../../git/git.fixtures.ts';
import { workSpend } from '../../limits/work.ts';
import { temporaryDirectory } from '../../temporary.fixtures.ts';
import { bindAgent } from '../agent.ts';
import { runRecipe, type Attempt } from '../run.ts';
import { editAttempts } from './edit-run.ts';

const scope = {
  repo: 'o/r',
  subject: { kind: 'repository' as const },
  version: 'h',
  stage: 'improve',
  rules: defaultIntentRules,
};
const task = buildTask('fix-signals', {
  goal: 'g',
  instructions: 'i',
  context: { repository: 'o/r', head: 'h' },
});
const recipe: Recipe = {
  id: 'r',
  summary: 'r',
  workTypes: [],
  steps: [{ id: 'climb', type: 'agent', summary: 'c', taskKind: 'fix-signals' }],
};
const ctx = {
  config: { repo: undefined, owner: undefined, issues: [] },
  events: { record: () => undefined, query: () => [] },
};

async function work() {
  const root = await temporaryDirectory('tolva-climb-');
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'code.txt': 'base\n' });
  git('add', '.');
  git('commit', '-qm', 'base');
  return { root, base: git('rev-parse', 'HEAD') };
}

describe('climbIn', () => {
  it('starts each round from the last kept one and drops the round that fails', async () => {
    const { root, base } = await work();
    const events: EventDraft[] = [];
    const record = (event: EventDraft) => events.push(event);
    const attempts = editAttempts({
      path: root,
      base,
      settings: { attempts: { 'fix-signals': { strategy: 'climb', rounds: 4 } } },
      scope,
      record,
      work: workSpend(ctx as never, { repo: 'o/r', work: 'improve' }, {}),
      isTest: () => false,
    });
    const seen: string[] = [];
    const climb = async (_steps: unknown, attempt?: Attempt) => {
      const cwd = await attempts.cwd(attempt);
      const before = await readFile(join(cwd, 'code.txt'), 'utf8');
      seen.push(before);
      const files = { 'code.txt': `${before}round ${attempt?.index}\n` };
      const agent = editingAgent([{ files, reply: editReply('fix-signals') }]);
      const passes = (attempt?.index ?? 0) < 2;
      const check = async () =>
        passes ? { ok: true as const, value: [] } : { ok: false as const, detail: 'no gain' };
      return bindAgent({ agent, task, cwd, check, scope });
    };
    const outcome = await runRecipe(recipe, {
      agents: { climb },
      record,
      attempt: attempts.attempt,
    });
    expect(seen).toEqual(['base\n', 'base\nround 0\n', 'base\nround 0\nround 1\n']);
    expect(outcome.steps[0]).toMatchObject({ status: 'passed', attempt: 1 });
    expect(await readFile(join(root, 'code.txt'), 'utf8')).toBe('base\nround 0\nround 1\n');
    expect(events.at(-1)).toMatchObject({
      kind: 'attempt/result',
      payload: { strategy: 'climb', chosen: 1 },
    });
  });
});
