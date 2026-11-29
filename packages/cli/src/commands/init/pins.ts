import type { Forge } from '@tolva/forge';

/** Pins tolva's own CI already uses, so most workflows need no lookups. */
const known: Record<string, string> = {
  'actions/checkout': '3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
  'actions/setup-node': '949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0',
  'pnpm/action-setup': '73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1',
  'anchore/sbom-action': 'dfcb83b97731532d72be422cbc51ee64adb6fd56 # v0.24.4',
};

/** `action@sha # tag` for each action, from the known pins or the action's latest release; unresolvable ones are left out. */
export async function pinActions(forge: Forge, actions: string[]): Promise<Map<string, string>> {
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
