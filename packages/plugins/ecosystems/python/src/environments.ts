import { quotedValues, type PackageTable } from './toml-lines.ts';

/** The markers each uv.lock version is depended on under, keyed `name version`. */
export type EdgeMarkers = Map<string, string | undefined>;

/**
 * The environments uv locks a version for: its `resolution-markers`, else the `marker`s of the
 * dependency entries that name it by version; none when any entry names it unconditionally.
 */
export function uvEnvironment(head: string[], key: string, edges: EdgeMarkers): string | undefined {
  return joined(resolutionMarkers(head)) ?? edges.get(key);
}

/** The `{ name = "x", version = "1", ..., marker = "..." }` dependency entries of a uv.lock. */
export function edgeMarkers(text: string): EdgeMarkers {
  const edges = [...text.matchAll(/\{\s*name\s*=\s*"([^"]+)",\s*version\s*=\s*"([^"]+)"[^\n]*/g)];
  const groups = Map.groupBy(edges, ([, name, version]) => `${name} ${version}`);
  return new Map(
    [...groups].map(([key, matches]) => {
      const markers = matches.map(([line]) => /marker\s*=\s*"([^"]*)"/.exec(line)?.[1]);
      return [key, markers.includes(undefined) ? undefined : joined(markers.map(String))];
    }),
  );
}

/** The environments Poetry locks a version for: its `markers`, else its `python-versions`. */
export function poetryEnvironment({ head }: PackageTable): string | undefined {
  const value = rawField(head, 'markers') ?? rawField(head, 'python-versions');
  return value === undefined ? undefined : unquoted(value);
}

function resolutionMarkers(head: string[]): string[] {
  const start = head.findIndex((line) => /^resolution-markers\s*=\s*\[/.test(line));
  if (start === -1) return [];
  const end = head.findIndex((line, index) => index >= start && line.trimEnd().endsWith(']'));
  return quotedValues(head.slice(start, end === -1 ? undefined : end + 1).join('\n'));
}

function joined(markers: string[]): string | undefined {
  const each = [...new Set(markers)].toSorted();
  return each.length < 2 ? each[0] : each.map((marker) => `(${marker})`).join(' or ');
}

/** A basic TOML string without its quotes and escapes; an inline table as written. */
function unquoted(value: string): string {
  try {
    return value.startsWith('"') ? String(JSON.parse(value)) : value;
  } catch {
    return value;
  }
}

/** The value of `key = value` as written, quotes and escapes included, as an inline table. */
function rawField(lines: string[], key: string): string | undefined {
  const pattern = new RegExp(`^${key.replaceAll('-', '\\-')}\\s*=\\s*(.+)$`);
  return lines.map((line) => pattern.exec(line.trim())?.[1]).find((each) => each !== undefined);
}
