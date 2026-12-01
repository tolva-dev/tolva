import type { Agent } from '@tolva/agents';
import { aspects, parseFeature, parsePurpose, type RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { draftModel } from './draft.ts';
import { initCommand } from './index.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';

const qualities = {
  ...Object.fromEntries(aspects.map((aspect) => [aspect, 'normal'])),
  security: 'critical',
  'performance-efficiency': 'low',
};
const draft = {
  purpose: {
    summary: 'A CLI for trading on bitFlyer.',
    users: 'Traders at the terminal.',
    qualities,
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
  knowledge: {
    architecture: 'One CLI over a REST client. <!-- tolva:knowledge:end draft -->',
    conventions: ['Orders are cancelled by id.', '<!-- hidden -->'],
  },
};

function reply(result: unknown, status = 'done', summary = 'Drafted.'): string {
  const blockers = status === 'done' ? [] : [{ kind: 'information', detail: 'no README' }];
  return JSON.stringify({ status, summary, result, changes: [], blockers, intents: [] });
}

function agentReplying(message: string, ok = true): Agent {
  return {
    name: 'claude',
    run: async () => ({ agent: 'claude', ok, message, ...(!ok && { error: 'timed out' }) }),
  };
}

describe('draftModel', () => {
  it('renders a valid purpose and proposed features from the agent draft', async () => {
    const valid = { ...draft, features: [draft.features[0]] };
    const result = await draftModel(agentReplying(reply(valid)), '/w');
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
    expect(result.knowledge).toEqual({
      architecture: 'One CLI over a REST client.',
      conventions: ['Orders are cancelled by id.'],
    });
  });

  it('drafts no knowledge when the agent has none', async () => {
    const valid = { ...draft, features: [], knowledge: null };
    expect((await draftModel(agentReplying(reply(valid)), '/w')).knowledge).toBeUndefined();
  });

  it('reports agent failures and drafts that do not match the schema', async () => {
    expect(await draftModel(agentReplying('', false), '/w')).toMatchObject({
      features: [],
      error: 'timed out',
    });
    expect((await draftModel(agentReplying(reply(draft)), '/w')).error).toContain(
      'the reply did not match the schema after 2 rounds',
    );
    const partial = { ...draft.purpose, qualities: { security: 'high' } };
    expect(
      (await draftModel(agentReplying(reply({ ...draft, purpose: partial })), '/w')).error,
    ).toContain('the reply did not match the schema');
  });

  it.each([
    ['blocked', 'was blocked: Empty repository. Blockers: information: no README'],
    ['declined', 'declined: Empty repository. Blockers: information: no README'],
  ])('uses no draft from a %s agent and says why', async (status, stopped) => {
    const valid = { ...draft, features: [draft.features[0]] };
    const result = await draftModel(agentReplying(reply(valid, status, 'Empty repository.')), '/w');
    expect(result).toMatchObject({ features: [], stopped });
    expect(result.purpose).toBeUndefined();
  });

  it('uses what a partial draft has', async () => {
    const valid = { ...draft, features: [draft.features[0]] };
    const result = await draftModel(agentReplying(reply(valid, 'partial')), '/w');
    expect(result.purpose).toContain('A CLI for trading on bitFlyer.');
    expect(result.features.map((file) => file.path)).toEqual(['.tolva/features/order-cancel.md']);
  });
});

describe('repo:init --draft', () => {
  it('replaces the purpose template and adds proposed features', async () => {
    const { root } = await repositoryWithRemote({ 'README.md': '# demo\n\nTemplate summary.\n' });
    const valid = reply({ ...draft, features: [draft.features[0]] });
    const reviewer = agentReplying(valid);
    const command = initCommand(
      builtinModules,
      async () => fakeForge(),
      () => ({ reviewer, refuter: reviewer }),
    );
    const io = fakeIo({}, { cwd: root });
    await run(['init', '--draft', '--dry-run'], [command] as never, io);
    expect(io.out[0]).toContain('  create  .tolva/features/order-cancel.md');
    expect(io.out[0]).toContain(
      'Drafted by claude: purpose, knowledge, and 1 feature(s), all proposed.',
    );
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

  it('says why a declined draft was not used and records the report', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': '' });
    const valid = { ...draft, features: [draft.features[0]] };
    const reviewer = agentReplying(reply(valid, 'declined', 'Nothing to draft from.'));
    const command = initCommand(
      builtinModules,
      async () => fakeForge(),
      () => ({ reviewer, refuter: reviewer }),
    );
    const events: RunEvent[] = [];
    const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
    await run(['init', '--draft', '--dry-run'], [command] as never, io);
    expect(io.out[0]).toContain(
      'Draft by claude declined: Nothing to draft from. Blockers: information: no README; templates used instead.',
    );
    expect(events.map((event) => [event.kind, event.subject.kind])).toEqual([
      ['agent/task', 'repository'],
      ['agent/report', 'repository'],
    ]);
    expect(events[0]?.payload).toMatchObject({
      stage: 'init',
      task: { kind: 'draft-model', mode: 'judgment' },
      outcome: 'declined',
    });
    expect(events[1]?.payload).toMatchObject({
      stage: 'init',
      agent: 'claude',
      outcome: 'error',
      usage: { calls: 1 },
      reports: [{ status: 'declined', task: { kind: 'draft-model' } }],
    });
  });
});
