import { matchesQuery, type EventDraft, type RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import type { Agent } from '@tolva/agents';
import { builtins } from '../../../../runtime/builtins/index.ts';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { fakeForge } from '../../../../runtime/forge/forge.fixtures.ts';
import { classifyPull, type PullTypeInput } from './classify.ts';

const head = 'h'.repeat(40);
const pull = { number: 5, title: 'Make saving faster', body: 'Saving is slow.' };

const tuned = { repo: { recipes: { refactor: { budget: { calls: 4 } } } } };

function context(log: EventDraft[] = [], config: object = tuned) {
  const record = (event: EventDraft) => log.push(event);
  const query = (q: Parameters<typeof matchesQuery>[1]) =>
    (log as RunEvent[]).filter((event) => matchesQuery(event, q)).toReversed();
  return { config, cwd: '/x', events: { record, query } } as unknown as CommandContext;
}

function classifierAgent(workType = 'refactor') {
  const message = JSON.stringify({
    ...{ status: 'done', summary: 'Typed.', changes: [], blockers: [], intents: [] },
    result: { workType, reason: 'it restructures' },
  });
  const run = vi.fn(async () => ({ agent: 'claude' as const, ok: true, message }));
  return { name: 'claude', run } satisfies Agent;
}

function input(fields: Partial<PullTypeInput> = {}, log: EventDraft[] = []): PullTypeInput {
  return {
    ctx: context(log),
    forge: fakeForge(),
    registry: builtins,
    pull,
    head,
    profile: { origin: 'human', labels: [], files: [] },
    ...fields,
  };
}

const classified = (log: EventDraft[]) => log.filter((event) => event.kind === 'work/classified');

describe('classifyPull', () => {
  it('types a pull request by its labels and records it once per head', async () => {
    const log: EventDraft[] = [];
    const typing = input({ profile: { origin: 'human', labels: ['bug'], files: [] } }, log);
    const typed = await classifyPull(typing);
    await classifyPull(typing);
    expect(typed).toMatchObject({ classification: { workType: 'bug-fix' }, recipe: 'bugfix' });
    expect(typed?.settings.guidance).toContain('This work is a bug fix.');
    expect(classified(log)).toMatchObject([
      {
        subject: { kind: 'pull', number: 5 },
        version: head,
        payload: { workType: 'bug-fix', source: 'rule', recipe: 'bugfix' },
      },
    ]);
  });

  it('takes a `/tolva type` answer on the pull request over every rule', async () => {
    const log: EventDraft[] = [];
    const comment = { author: 'owner', body: '/tolva type refactor', createdAt: '2026-12-01' };
    const forge = fakeForge({
      issueComments: vi.fn(async () => [comment]),
      canWrite: vi.fn(async () => true),
    });
    const profile = { origin: 'human', labels: ['bug'], files: [] };
    const typed = await classifyPull(input({ forge, profile }, log));
    expect(typed?.classification).toMatchObject({ workType: 'refactor', source: 'override' });
    expect(log.map((event) => event.kind)).toContain('decision/answered');
  });

  it('carries the type of the planned issue a Build pull request implements', async () => {
    const log: EventDraft[] = [
      {
        ...{ repo: 'o/r', subject: { kind: 'issue', number: 3 }, version: 'v' },
        ...{ kind: 'work/classified', payload: { workType: 'refactor', source: 'plan' } },
      } as EventDraft,
    ];
    const body = 'Implements #3 (`a`), planned from #1: A.';
    const profile = { origin: 'build', labels: [], files: [] };
    const typed = await classifyPull(input({ pull: { ...pull, body }, profile }, log));
    expect(typed?.classification).toMatchObject({ workType: 'refactor', source: 'plan' });
  });

  it('reads the work type marker of a Build pull request, without a run log', async () => {
    const body = 'Implements #3 (`a`), planned from #1: A.\n\n<!-- tolva:work-type bug-fix -->';
    const build = { origin: 'build', labels: [], files: [] };
    const typed = await classifyPull(input({ pull: { ...pull, body }, profile: build }));
    expect(typed?.classification).toMatchObject({ workType: 'bug-fix', source: 'plan' });
    const human = { ...build, origin: 'human' };
    const untrusted = await classifyPull(input({ pull: { ...pull, body }, profile: human }));
    expect(untrusted).toBeUndefined();
  });

  it('falls back to feature-slice for Build’s own', async () => {
    const typed = await classifyPull(
      input({ profile: { origin: 'build', labels: [], files: [] } }),
    );
    expect(typed?.classification.workType).toBe('feature-slice');
  });

  it('types an update bot’s pull request as a dependency update, over its labels', async () => {
    const dependency = { name: 'vite', jump: 'major' as const };
    const profile = { origin: 'dependency', dependency, labels: ['bug'], files: [] };
    const typed = await classifyPull(input({ profile }));
    expect(typed).toMatchObject({
      classification: { workType: 'dependency-update', source: 'rule' },
      recipe: 'dependency-update',
    });
    expect(typed?.settings.guidance).toContain('dependency update');
  });

  it('judges a person’s free text once per title and body', async () => {
    const log: EventDraft[] = [];
    const agent = classifierAgent();
    const agentsFor = () => ({ reviewer: agent, refuter: agent });
    const text = { title: pull.title, body: pull.body };
    const profile = { origin: 'human', labels: [], files: [], text };
    const first = await classifyPull(input({ profile, agentsFor }, log));
    const later = await classifyPull(input({ profile, agentsFor, head: 'g'.repeat(40) }, log));
    expect(agent.run).toHaveBeenCalledTimes(1);
    expect([first, later].map((each) => each?.classification.source)).toEqual([
      'judgment',
      'judgment',
    ]);
    expect(classified(log)).toHaveLength(2);
    expect(classified(log)[0]?.payload).toHaveProperty('digest');
  });

  it('asks no model when no recipes config could use the type', async () => {
    const agent = classifierAgent();
    const agentsFor = () => ({ reviewer: agent, refuter: agent });
    const text = { title: pull.title, body: pull.body };
    const profile = { origin: 'human', labels: [], files: [], text };
    const typed = await classifyPull(input({ ctx: context([], {}), profile, agentsFor }));
    expect(typed).toBeUndefined();
    expect(agent.run).not.toHaveBeenCalled();
  });

  it('leaves a person’s pull request untyped without an agent, as in CI', async () => {
    const text = { title: pull.title, body: pull.body };
    const profile = { origin: 'human', labels: [], files: [], text };
    expect(await classifyPull(input({ profile }))).toBeUndefined();
  });
});
