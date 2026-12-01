import { describe, expect, it } from 'vitest';
import { buildTask } from './build-task.ts';
import { guidedAgent, withGuidance } from './guidance.ts';

const task = buildTask('review', {
  goal: 'g',
  instructions: 'i',
  context: { repository: 'o/r', head: 'h' },
});

describe('withGuidance', () => {
  it('adds the knowledge, the file for the kind, and the owner guidance', () => {
    const guided = withGuidance(task, {
      knowledge: 'Layered.',
      kinds: { review: 'Mind the cache.', refute: 'other kind' },
      owner: 'Be brief.',
    });
    expect(guided.guidance?.repository).toBe(
      'Repository knowledge (.tolva/knowledge.md):\nLayered.\n\n' +
        'For review tasks (.tolva/prompts/review.md):\nMind the cache.',
    );
    expect(guided.guidance?.owner).toBe('Be brief.');
  });

  it('keeps guidance the task already has and leaves a task without any as it is', () => {
    const typed = { ...task, guidance: { workType: 'w', owner: 'mine' } };
    expect(withGuidance(typed, { owner: 'theirs' }).guidance).toEqual({
      workType: 'w',
      owner: 'mine',
    });
    expect(withGuidance(task, { kinds: { refute: 'x' } })).toBe(task);
    expect(withGuidance(task)).toBe(task);
  });
});

describe('guidedAgent', () => {
  const agent = { name: 'a', run: async () => ({ agent: 'a', ok: true, message: '' }) };

  it('attaches guidance only when there is some', () => {
    expect(guidedAgent(agent, {})).toBe(agent);
    expect(guidedAgent(agent, { owner: 'o' }).guidance).toEqual({ owner: 'o' });
  });
});
