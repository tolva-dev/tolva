import type { OwnerConfig } from '../config/config.ts';

/** Top-level owner config sections that hold a forge's settings from before `forges:`. */
export const deprecatedForgeSections: readonly string[] = ['github'];

/** A forge's owner config settings: `forges.<id>`, else its deprecated top-level section. */
export function forgeSettings(owner: OwnerConfig | undefined, id: string): unknown {
  return owner?.forges?.[id] ?? (deprecatedSections(owner)[id] as unknown);
}

/** The deprecated top-level forge sections the owner config still has, by id. */
export function legacyForgeSections(owner: OwnerConfig | undefined): string[] {
  return Object.keys(deprecatedSections(owner));
}

function deprecatedSections(owner: OwnerConfig | undefined): Record<string, unknown> {
  const sections = owner as Record<string, unknown> | undefined;
  return Object.fromEntries(
    deprecatedForgeSections
      .filter((id) => sections?.[id] !== undefined)
      .map((id) => [id, sections?.[id]]),
  );
}
