import type { ForgeView } from '@tolva/forge';

/** Why writes are stopped for the repository, or undefined when they are not. */
export async function heldBy(forge: ForgeView): Promise<string | undefined> {
  const issue = await forge.hold();
  return issue === undefined ? undefined : `held by #${issue} (tolva:hold)`;
}
