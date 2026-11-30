import { describe, expect, it } from 'vitest';
import { agentCode, agentText, agentTextLimits, type AgentTextField } from './agent-text.ts';

describe('agentText', () => {
  it.each<[AgentTextField, string, string]>([
    ['title', 'Adds <!-- tolva:own --> instead', 'Adds instead'],
    ['title', 'one\n## two\tthree', 'one ## two three'],
    ['title', 'a | b \\| c', 'a \\| b \\| c'],
    ['line', '  spaced  ', 'spaced'],
    ['paragraph', 'first\n\nsecond <!-- x -->', 'first\n\nsecond'],
    ['paragraph', 'open <!-- never closed', 'open'],
    ['summary', 'ping @octocat', 'ping @octocat'],
  ])('shapes a %s', (field, text, shown) => {
    expect(agentText(text, field)).toBe(shown);
  });

  it.each(Object.entries(agentTextLimits))('keeps a %s within %i characters', (field, limit) => {
    const shown = agentText('x'.repeat(limit + 50), field as AgentTextField);
    expect(shown).toHaveLength(limit);
    expect(shown.endsWith('…')).toBe(true);
  });
});

describe('agentCode', () => {
  it('keeps the code, removes comments, and drops what is too long', () => {
    expect(agentCode('  a + b;\n')).toBe('  a + b;\n');
    expect(agentCode('a<!-- tolva:own -->b')).toBe('ab');
    expect(agentCode('x'.repeat(agentTextLimits.code + 1))).toBeNull();
  });
});
