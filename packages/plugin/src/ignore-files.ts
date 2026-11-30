/**
 * A file a tool reads ignores from (suppressed advisories, rules, paths), so Verify can flag a
 * change that adds or widens one instead of fixing what the tool found.
 */
export interface IgnoreFile {
  /** The tool that reads it, such as `osv-scanner`. */
  tool: string;
  /** Globs of the file relative to the repository root, matched with node:path `matchesGlob`. */
  paths: string[];
  /**
   * Every ignore the file declares, one stable line each, such as `IgnoredVulns: GHSA-xxxx until
   * 2026-01-01`: a widened ignore reads as a new line. A throw counts as none, for a file the
   * tool could not parse either.
   */
  entries(content: string, path: string): string[];
  /**
   * A key of the module's config section that must be `true` for the tool to read the file, as
   * knip reads the repository's config only in the mode the repository opts into; always when omitted.
   */
  optIn?: string;
}

/** `prefix: item` for each item of an array, `prefix: value` for any other present value. */
export function listed(prefix: string, value: unknown): string[] {
  if (value === undefined || value === null) return [];
  const items = Array.isArray(value) ? value : [value];
  return items.map(
    (item) => `${prefix}: ${typeof item === 'string' ? item : JSON.stringify(item)}`,
  );
}

/** The value as a plain object, or an empty one, for walking parsed configuration. */
export function objectOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
