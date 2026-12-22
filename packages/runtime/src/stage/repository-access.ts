import type { Forge } from '@tolva/forge';
import type { CommandContext } from '../cli/command.ts';
import { defaultPolicy } from '../config/policy.ts';
import { writeAccess } from '../writer/access.ts';
import { heldBy } from './hold.ts';

type ForgeFor = (root: string, env: Record<string, string | undefined>) => Promise<Forge>;

/**
 * A repository stage's access to the origin forge under the default branch's policy: the context,
 * the read-only view, the writer, and why writes are held when they are.
 */
export async function repositoryAccess(context: CommandContext, forgeFor: ForgeFor) {
  const tolva = await forgeFor(context.cwd, context.env);
  const ctx = await defaultPolicy(context, tolva);
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  return { ctx, forge, writer, held: await heldBy(forge) };
}
