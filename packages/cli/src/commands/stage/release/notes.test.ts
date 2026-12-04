import type { Agent } from '@tolva/agents';
import { matchesQuery, type EventDraft, type RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import type { RecipeSettings } from '../../../runtime/recipes/settings.ts';
import { draftNotes } from './notes.ts';
import type { NotesInput } from './notes-task.ts';

const settings: RecipeSettings = { workType: 'release', agents: {}, attempts: {}, budget: {} };
const entry = {
  ...{ pull: 3, title: 'feat: parse faster', url: 'u/3' },
  ...{ section: 'Features' as const, body: 'B' },
};
const input: NotesInput = { version: '1.1.0', entries: [entry] };

function context(log: EventDraft[], config: object = {}) {
  const record = (event: EventDraft) => log.push(event);
  const query = (q: Parameters<typeof matchesQuery>[1]) =>
    (log as RunEvent[]).filter((event) => matchesQuery(event, q)).toReversed();
  return { config, cwd: '/x', events: { record, query } } as unknown as CommandContext;
}

function agentReplying(status: string, result: unknown): Agent {
  const message = JSON.stringify({
    ...{ status, summary: 'Notes.', changes: [], blockers: [], intents: [] },
    result,
  });
  return { name: 'claude', run: vi.fn(async () => ({ agent: 'claude', ok: true, message })) };
}

function sources(agent: Agent | undefined) {
  const agentsFor = () => {
    if (!agent) throw new Error('no agent on the PATH');
    return { reviewer: agent, implementer: agent };
  };
  return { repo: 'o/r', head: 'h', agentsFor: agentsFor as never, settings };
}

const prose = { summary: 'Faster parsing.', lines: [{ pull: 3, text: 'Parse faster' }] };

describe('draftNotes', () => {
  it('returns the prose of a done call and records it', async () => {
    const log: EventDraft[] = [];
    const notes = await draftNotes(context(log), input, sources(agentReplying('done', prose)));
    expect(notes).toEqual(prose);
    expect(log.map((event) => event.kind)).toContain('agent/report');
    expect(log.find((event) => event.kind === 'agent/report')?.payload).toMatchObject({
      outcome: 'ran',
    });
  });

  it('records an error when the call reports no usable notes', async () => {
    const log: EventDraft[] = [];
    const blocked = agentReplying('blocked', prose);
    expect(await draftNotes(context(log), input, sources(blocked))).toBeUndefined();
    expect(log.find((event) => event.kind === 'agent/report')?.payload).toMatchObject({
      outcome: 'failed',
      reason: 'the call wrote no usable notes',
    });
  });

  it.each<[string, Agent | undefined, NotesInput]>([
    ['no agent is available', undefined, input],
    ['nothing merged', agentReplying('done', prose), { ...input, entries: [] }],
  ])('skips the call when %s', async (_, agent, given) => {
    const log: EventDraft[] = [];
    expect(await draftNotes(context(log), given, sources(agent))).toBeUndefined();
    expect(log).toEqual([]);
  });
});
