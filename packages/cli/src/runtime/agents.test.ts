import { describe, expect, it } from 'vitest';
import { agentGuidance, pickAgents } from './agents.ts';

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
