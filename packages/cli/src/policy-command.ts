import type { Effect } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { withPolicyAgents } from '@tolva/runtime/agent-run.ts';
import { pickAgents, type AgentPicker, type AgentsFor } from '@tolva/runtime/agents.ts';
import { exitCodes, type CommandContext } from '@tolva/runtime/cli/command.ts';
import { originForge } from '@tolva/runtime/forge/forge.ts';
import type { ForgeFactory } from './commands/quality/fix/index.ts';

/** The work of a command that calls agents under the default branch's policy. */
export type PolicyWork<T> = (ctx: CommandContext, tolva: Forge, agentsFor: AgentsFor) => Promise<T>;

/** `work` as a command's run: on the origin forge with the configured agents unless given others. */
export function policyAgentsRun<T>(
  work: PolicyWork<T>,
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  return withPolicyAgents(forgeFor, agentsFor, work);
}

/** A run that finished with `result` and these effects. */
export function finished<R>(result: R, effects: Effect[]) {
  return { result, effects, exitCode: exitCodes.ok };
}
