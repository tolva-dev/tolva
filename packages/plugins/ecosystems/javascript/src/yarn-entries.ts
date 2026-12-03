/** One entry of a yarn.lock: the descriptors it resolves, its version, and what it depends on. */
export interface YarnEntry {
  descriptors: string[];
  version: string;
  dependencies: [name: string, range: string][];
}

/** The entries of a yarn.lock, v1 (`version "1.0.0"`) or Berry (`version: 1.0.0`). */
export function yarnEntries(text: string): YarnEntry[] {
  return blocks(text).flatMap((lines) => {
    const [header = '', ...body] = lines;
    const version = body.map(versionOf).find((each) => each !== undefined);
    if (version === undefined || header.startsWith('__metadata')) return [];
    return [{ descriptors: descriptorsOf(header), version, dependencies: dependenciesOf(body) }];
  });
}

/** Whether a yarn.lock was written by Berry (yarn 2 and later). */
export function isBerry(text: string): boolean {
  return /^__metadata:/m.test(text);
}

function blocks(text: string): string[][] {
  const headers = /^[^\s#].*:$/;
  return text.split('\n').reduce<string[][]>((all, line) => {
    if (headers.test(line)) return [...all, [line]];
    all.at(-1)?.push(line);
    return all;
  }, []);
}

function descriptorsOf(header: string): string[] {
  return header
    .slice(0, -1)
    .split(',')
    .map((each) => each.trim().replaceAll('"', ''));
}

function versionOf(line: string): string | undefined {
  const match = /^ {2}version:? (.+)$/.exec(line);
  return match?.[1] === undefined ? undefined : unquote(match[1].trim());
}

function dependenciesOf(body: string[]): [string, string][] {
  const start = body.findIndex((line) => /^ {2}dependencies:$/.test(line));
  if (start === -1) return [];
  const rest = body.slice(start + 1);
  const end = rest.findIndex((line) => !line.startsWith('    '));
  return rest.slice(0, end === -1 ? undefined : end).map(dependencyOf);
}

/** `name "range"` (v1) or `name: range` (Berry), either part possibly quoted. */
function dependencyOf(line: string): [string, string] {
  const match = /^\s*("[^"]+"|[^\s:]+):?\s+(.+)$/.exec(line);
  return [unquote(match?.[1] ?? ''), unquote(match?.[2]?.trim() ?? '')];
}

function unquote(text: string): string {
  return text.replace(/^"(.*)"$/, '$1');
}
