import type { ForgeView } from '@tolva/forge';

/** `ref@sha # tag` for each reference, from the known pins or its latest release; unresolvable ones are left out. */
export async function pinActions(
  forge: ForgeView,
  actions: string[],
  known: Record<string, string> = {},
): Promise<Map<string, string>> {
  const pins = await Promise.all(
    actions.map(async (action) => {
      if (known[action]) return [action, `${action}@${known[action]}`] as const;
      const tag = await forge.latestRelease(action).catch(() => undefined);
      const sha = tag && (await forge.resolveRef(action, tag).catch(() => undefined));
      return sha ? ([action, `${action}@${sha} # ${tag}`] as const) : undefined;
    }),
  );
  return new Map(pins.filter((pin) => pin !== undefined));
}
