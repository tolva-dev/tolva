import type { UncoveredFeature } from './coverage.ts';

/** What a pull request names: its title, body, head branch, and the files it changes. */
export interface Change {
  title: string;
  body: string;
  headRef: string;
  files: readonly string[];
}

/**
 * Pure: the features a change touches: their id (or its snake case form) appears as a whole word
 * in a changed file's path, such as the feature file itself, or in the title, body, or branch,
 * as a Build implementation names the features of its claims.
 */
export function touchedBy(
  features: readonly UncoveredFeature[],
  change: Change,
): UncoveredFeature[] {
  const texts = [change.title, change.body, change.headRef, ...change.files].map((text) =>
    text.toLowerCase(),
  );
  return features.filter(({ feature }) =>
    namesOf(feature.id).some((name) => texts.some((text) => mentions(text, name))),
  );
}

function namesOf(id: string): string[] {
  const kebab = id.toLowerCase();
  return [...new Set([kebab, kebab.replaceAll('-', '_')])];
}

function mentions(text: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(text);
}
