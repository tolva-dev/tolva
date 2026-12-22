import { promptLayers, systemPrompt, taskPrompt } from '@tolva/agents';
import { agentKindNames, agentReplySchema } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { untrusted, untrustedTasks } from './untrusted.fixtures.ts';

describe('untrusted text in prompts', () => {
  it('has a builder for every agent kind', () => {
    expect(Object.keys(untrustedTasks).sort()).toEqual([...agentKindNames].sort());
  });

  it.each(agentKindNames)('keeps %s task inputs out of the system prompt', (kind) => {
    const task = untrustedTasks[kind]();
    const schema = agentReplySchema(kind);
    expect(systemPrompt(promptLayers(task))).not.toContain(untrusted);
    expect(systemPrompt(promptLayers(task, schema))).not.toContain(untrusted);
    expect(taskPrompt(task)).toContain(untrusted);
  });
});
