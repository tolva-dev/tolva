import type { Entry } from '@tolva/plugin';

const coordinate =
  /(addSbtPlugin\(\s*)?"([\w.-]+)"\s*(%%%|%%|%)\s*"([\w.-]+)"\s*%\s*(?:"([^"]+)"|([A-Za-z_]\w*)\b(?!\s*\())/g;
const versionValue = /\b(?:val|lazy val)\s+(\w+)\s*=\s*"([^"]+)"/g;

/** The sbt binary versions plugins are published for: `sbt-scoverage_2.12_1.0`. */
const sbtPluginSuffix = '_2.12_1.0';

/**
 * Library and plugin coordinates in an sbt build file, with versions written inline or as a `val`
 * of the same file. Cross-built libraries (`%%`, `%%%`) are named `group::artifact`, as coursier
 * writes them; plugins by the artifact sbt resolves.
 */
export function sbtEntries(text: string): Entry[] {
  const values = new Map(
    [...text.matchAll(versionValue)].map(([, name = '', v = '']) => [name, v]),
  );
  return [...text.matchAll(coordinate)].flatMap(
    ([, plugin, group, operator, artifact, literal, ref]) => {
      const version = literal ?? (ref ? values.get(ref) : undefined);
      if (!version || !group || !artifact) return [];
      const name = plugin
        ? `${group}:${artifact}${sbtPluginSuffix}`
        : `${group}${operator === '%' ? ':' : '::'}${artifact}`;
      return [[name, version] as const];
    },
  );
}
