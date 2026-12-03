/** One `[[package]]` table of a lockfile: its own lines, then those of its subtables. */
export interface PackageTable {
  /** The lines before the first subtable, as `name = "x"`. */
  head: string[];
  /** Subtables by header, as `package.dependencies`. */
  subtables: Map<string, string[]>;
}

/** The `[[package]]` tables of a poetry.lock or uv.lock. */
export function packageTables(text: string): PackageTable[] {
  return text
    .split(/^\[\[package\]\]$/m)
    .slice(1)
    .map((table) => {
      const [head, ...rest] = sections(table);
      return {
        head: head?.lines ?? [],
        subtables: new Map(rest.map((each) => [each.header, each.lines])),
      };
    });
}

/** The sections of a TOML text by header; the lines before the first header come first, as `''`. */
export function sections(text: string): { header: string; lines: string[] }[] {
  return text.split('\n').reduce<{ header: string; lines: string[] }[]>(
    (all, line) => {
      const header = /^\[([^[\]]+)\]\s*$/.exec(line)?.[1];
      if (header !== undefined) return [...all, { header: header.trim(), lines: [] }];
      all.at(-1)?.lines.push(line);
      return all;
    },
    [{ header: '', lines: [] }],
  );
}

/** The string value of `key = "value"` among `lines`. */
export function stringField(lines: string[], key: string): string | undefined {
  const pattern = new RegExp(`^${key.replaceAll('-', '\\-')}\\s*=\\s*"([^"]*)"`);
  return lines.map((line) => pattern.exec(line.trim())?.[1]).find((each) => each !== undefined);
}

/** The quoted strings of `text` that are values, not keys, as the items of arrays. */
export function quotedValues(text: string): string[] {
  return [...text.matchAll(/"([^"]*)"(?!\s*=)|'([^']*)'(?!\s*=)/g)].map(
    (match) => match[1] ?? match[2] ?? '',
  );
}

/** The bare or quoted keys of `key = value` lines, as the dependency tables of Poetry. */
export function keysOf(lines: string[]): string[] {
  return lines.flatMap((line) => {
    const key = /^\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9][\w.-]*))\s*=/.exec(line);
    return key ? [key[1] ?? key[2] ?? key[3] ?? ''] : [];
  });
}

/** A PyPI name as PEP 503 compares names: lower case, runs of `-_.` as one `-`. */
export function normalizedName(name: string): string {
  return name.toLowerCase().replaceAll(/[-_.]+/g, '-');
}

/** The distribution name a PEP 508 requirement starts with, as `requests` of `requests[socks]>=2`. */
export function requirementName(requirement: string): string | undefined {
  return /^\s*([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)/.exec(requirement)?.[1];
}
