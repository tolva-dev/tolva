import { describe, expect, it } from 'vitest';
import { agentGuidance, pickAgents, taskAgent } from './agents.ts';

const gemini = { name: 'gemini', run: async () => ({ agent: 'gemini', ok: true, message: '' }) };
const runners = [{ id: 'gemini', command: 'gemini', create: () => gemini }];

const context = (repoGuidance?: object, guidance?: string) => ({
  config: { repo: undefined, repoGuidance, owner: { agents: { guidance } }, issues: [] },
  env: {},
  system: { nodeVersion: '26', commandExists: () => true, tools: () => ({}) as never },
});

describe('agent guidance', () => {
  it('combines the base branch guidance with the owner config', () => {
    const ctx = context({ knowledge: 'k', kinds: { review: 'r' } }, 'o');
    expect(agentGuidance(ctx as never)).toEqual({
      knowledge: 'k',
      kinds: { review: 'r' },
      owner: 'o',
    });
  });

  it('is carried by the picked agents', () => {
    const { reviewer, refuter } = pickAgents(
      context({ knowledge: 'k', kinds: {} }) as never,
      runners,
    );
    expect(reviewer).toMatchObject({ name: 'gemini', guidance: { knowledge: 'k' } });
    expect(refuter).toMatchObject({ guidance: { knowledge: 'k' } });
  });
});

describe('agents a recipe chooses', () => {
  const runner = (id: string) => ({
    id,
    command: id,
    create: (_env: object, options?: { model?: string }) => ({
      ...gemini,
      name: id,
      model: options?.model,
    }),
  });
  const both = [runner('claude'), runner('codex')];
  const on = (path: string[]) => ({
    ...context(),
    system: { ...context().system, commandExists: (command: string) => path.includes(command) },
  });

  it.each([
    [
      'the named runner with its model',
      ['claude', 'codex'],
      { agent: 'codex', model: 'o4' },
      { name: 'codex', model: 'o4' },
    ],
    [
      'the picked runner with a model alone',
      ['claude', 'codex'],
      { model: 'opus' },
      { name: 'claude', model: 'opus' },
    ],
    [
      'the picked agent when the named one is not on the PATH',
      ['claude'],
      { agent: 'codex' },
      { name: 'claude', model: undefined },
    ],
    [
      'the picked agent for an unknown runner',
      ['claude'],
      { agent: 'gemini' },
      { name: 'claude', model: undefined },
    ],
    [
      'the picked agent without a choice',
      ['claude'],
      undefined,
      { name: 'claude', model: undefined },
    ],
  ])('gives %s', (_, path, choice, expected) => {
    const picked = pickAgents(on(path) as never, both);
    expect(taskAgent(picked, choice)).toMatchObject(expected);
  });

  it('falls back to the reviewer of a picker without choices', () => {
    expect(taskAgent({ reviewer: gemini, refuter: gemini }, { agent: 'codex' })).toBe(gemini);
  });
});
