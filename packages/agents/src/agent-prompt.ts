import { agentReplySchema, type PromptLayer } from '@tolva/core';
import type { AgentTask } from '@tolva/plugin';
import type { Agent, AgentPrompt } from './agent.ts';
import { promptLayers, systemPrompt } from './prompt-layers.ts';
import { taskPrompt } from './task-prompt.ts';

/** The first prompt of a task and the layers its system prompt was built from. */
export interface FirstPrompt {
  prompt: AgentPrompt;
  layers: PromptLayer[];
}

/**
 * The first prompt of a task: the reply schema goes to the runner natively when it supports
 * structured output and into the contract layer otherwise, and the layers go to the system prompt
 * when the runner takes one and before the task otherwise.
 */
export function firstPrompt(agent: Agent, task: AgentTask, cwd: string): FirstPrompt {
  const schema = agentReplySchema(task.kind);
  const native = agent.capabilities?.structuredOutput === true;
  const layers = promptLayers(task, native ? undefined : schema);
  const prompt: AgentPrompt = {
    cwd,
    ...split(agent, systemPrompt(layers), taskPrompt(task)),
    mode: task.mode === 'edit' ? 'write' : 'read',
    ...(task.readDirs?.length && { readDirs: task.readDirs }),
    ...(task.session && { session: task.session }),
    ...(native && { schema }),
  };
  return { prompt, layers };
}

function split(agent: Agent, system: string, user: string) {
  return agent.capabilities?.systemPrompt === true
    ? { system, prompt: user }
    : { prompt: `${system}\n\n${user}` };
}
