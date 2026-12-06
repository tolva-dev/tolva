import type { Forge } from '@tolva/forge';
import { boundAgents, type AgentPicker, type AgentsFor } from './agents.ts';
import type { CommandContext } from './cli/command.ts';
import { defaultPolicy } from './config/policy.ts';
import { loadRegistry } from './plugins.ts';

type ForgeFor = (root: string, env: Record<string, string | undefined>) => Promise<Forge>;
type Work<T> = (ctx: CommandContext, tolva: Forge, agentsFor: AgentsFor) => Promise<T>;

/**
 * A command's run that works on the origin forge under the default branch's policy, with the
 * agents the registry configures bound to the forge's credentials.
 */
export function withPolicyAgents<T>(forgeFor: ForgeFor, agentsFor: AgentPicker, work: Work<T>) {
  return async (context: CommandContext): Promise<T> => {
    const tolva = await forgeFor(context.cwd, context.env);
    const ctx = await defaultPolicy(context, tolva);
    const { agents, forges } = await loadRegistry(ctx);
    return work(ctx, tolva, boundAgents(agentsFor, agents, forges));
  };
}
