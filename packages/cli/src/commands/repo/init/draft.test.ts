import type { Agent } from '@tolva/agents';
import { parseFeature, parsePurpose } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { draftModel } from './draft.ts';
import { initCommand } from './index.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';

const draft = {
  purpose: {
    summary: 'A CLI for trading on bitFlyer.',
    users: 'Traders at the terminal.',
    qualities: { security: 'critical', 'performance-efficiency': 'low' },
    nonGoals: 'A trading bot.',
  },
  features: [
    {
      id: 'order-cancel',
      title: 'Cancel an order',
      description: 'Cancel by id.',
      claims: ['removes the order'],
    },
    { id: 'Bad Id', title: 'x', description: 'x', claims: ['x'] },
  ],
};

function agentReplying(message: string, ok = true): Agent {
  return {
    name: 'claude',
    run: async () => ({ agent: 'claude', ok, message, ...(!ok && { error: 'timed out' }) }),
  };
}

describe('draftModel', () => {
  it('renders a valid purpose and proposed features from the agent draft', async () => {
    const valid = { ...draft, features: [draft.features[0]] };
    const result = await draftModel(agentReplying(JSON.stringify(valid)), '/w');
    const purpose = parsePurpose(result.purpose ?? '');
    expect(purpose).toMatchObject({ summary: 'A CLI for trading on bitFlyer.', issues: [] });
    expect(purpose.weights).toMatchObject({
      security: 'critical',
      'performance-efficiency': 'low',
      reliability: 'normal',
    });
    const [feature] = result.features;
    expect(feature?.path).toBe('.tolva/features/order-cancel.md');
    expect(parseFeature(feature?.path ?? '', feature?.content ?? '')).toMatchObject({
      status: 'proposed',
      claims: ['removes the order'],
      issues: [],
    });
  });

  it('reports agent failures and drafts that do not match the schema', async () => {
    expect(await draftModel(agentReplying('', false), '/w')).toEqual({
      features: [],
      error: 'timed out',
    });
    expect((await draftModel(agentReplying(JSON.stringify(draft)), '/w')).error).toContain(
      'the reply did not match the schema after 2 rounds',
    );
  });
});

describe('repo:init --draft', () => {
  it('replaces the purpose template and adds proposed features', async () => {
    const { root } = await repositoryWithRemote({ 'README.md': '# demo\n\nTemplate summary.\n' });
    const valid = JSON.stringify({ ...draft, features: [draft.features[0]] });
    const reviewer = agentReplying(valid);
    const command = initCommand(
      builtinModules,
      async () => fakeForge(),
      () => ({ reviewer, refuter: reviewer }),
    );
    const io = fakeIo({}, { cwd: root });
    await run(['init', '--draft', '--dry-run'], [command] as never, io);
    expect(io.out[0]).toContain('  create  .tolva/features/order-cancel.md');
    expect(io.out[0]).toContain('Drafted by claude: purpose and 1 feature(s), all proposed.');
  });

  it('falls back to templates when the draft fails', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': '' });
    const reviewer = agentReplying('', false);
    const command = initCommand(
      builtinModules,
      async () => fakeForge(),
      () => ({ reviewer, refuter: reviewer }),
    );
    const io = fakeIo({}, { cwd: root });
    await run(['init', '--draft', '--dry-run'], [command] as never, io);
    expect(io.out[0]).toContain('Draft by claude failed (timed out); templates used instead.');
    expect(io.out[0]).toContain('  create  .tolva/purpose.md');
  });
});
