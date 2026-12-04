/** A dependency a change bumps: its update ecosystem, its name, and the two versions. */
export interface DependencyUpdate {
  /** The reader's `ecosystem`, such as `npm`. */
  ecosystem: string;
  name: string;
  from: string;
  to: string;
  path: string;
}

/**
 * Reads the dependency updates of one update ecosystem from a diff, and what changed upstream. An
 * ecosystem or a CI provider registers it under `dependencyUpdates`; `stage:review` reads them all.
 */
export interface DependencyUpdateReader {
  /** The update ecosystem it reads, unique among readers: `npm`. */
  ecosystem: string;
  /** Its name for messages: `npm`, `GitHub Actions`. */
  name: string;
  /**
   * The updates a changed file makes; none when the file is not one this reader knows. Compare the
   * whole `base` and `head` files when the host read them (`blobUpdates`), else the hunks.
   */
  read(file: ChangedLines): DependencyUpdate[];
  /** Strings that refer to the dependency in code, to find where the repository uses it. */
  references(name: string): string[];
  /** Files that only list versions, such as manifests; no dependency's usage search reads them. */
  ignore?: string[];
  /** What changed between the two published versions. */
  upstream(update: DependencyUpdate, tools: UpstreamTools): Promise<UpstreamFacts>;
}

/** A changed file: its path, the lines it removes and adds, and the whole file on each side. */
export interface ChangedLines {
  path: string;
  added: string[];
  removed: string[];
  /** Each hunk's lines in order, prefixed with ` `, `-`, or `+`, for entries that span lines. */
  hunks?: string[][];
  /** The whole file at the base (the merge base); undefined when it is new or was not read. */
  base?: string;
  /** The whole file at the head; undefined when the change deletes it or it was not read. */
  head?: string;
}

/** What the host lends a reader to look upstream. */
export interface UpstreamTools {
  run(command: string, args: string[]): Promise<string>;
  /** The files changed between two refs of a repository on the forge, by `owner/name`. */
  compare(slug: string, from: string, to: string): Promise<{ filename: string; patch?: string }[]>;
  /** GETs a URL with the host's timeout and size limit; rejects when the status is not 2xx. */
  fetch(url: string, headers?: Record<string, string>): Promise<Uint8Array>;
  /** A file of the repository at the pull request head; undefined when it is missing. */
  read?(path: string): Promise<string | undefined>;
}

export interface UpstreamFacts {
  /** The diff between the versions; the host truncates it. */
  diff: string;
  notes: string[];
  /** Findings that need no model, such as a new install script. */
  findings: UpstreamFinding[];
}

export interface UpstreamFinding {
  path: string;
  severity: 'low' | 'medium' | 'high';
  title: string;
  reasoning: string;
}

/**
 * Pairs the removed and added lines of a file that `pattern` matches by name (group 1) and version
 * (group 3, else group 2), as updates whose version changed; `skip` drops names that are not
 * dependencies. Range prefixes such as `^` are trimmed from versions.
 */
export function pairedUpdates(
  file: ChangedLines,
  pattern: RegExp,
  ecosystem: string,
  skip: (name: string) => boolean = () => false,
): DependencyUpdate[] {
  const before = versionsIn(file.removed, pattern);
  return [...versionsIn(file.added, pattern).entries()].flatMap(([name, to]) => {
    const from = before.get(name);
    if (skip(name) || !from || from === to) return [];
    return [{ ecosystem, name, from: trimmed(from), to: trimmed(to), path: file.path }];
  });
}

function versionsIn(lines: string[], pattern: RegExp): Map<string, string> {
  return new Map(
    lines.flatMap((line) => {
      const match = pattern.exec(line.trim());
      return match?.[1] && match[2] ? [[match[1], match[3] ?? match[2]] as const] : [];
    }),
  );
}

const rangePrefix = new Set(['^', '~', '>', '<', '=', ' ']);

function trimmed(version: string): string {
  const start = [...version].findIndex((char) => !rangePrefix.has(char));
  return start === -1 ? '' : version.slice(start);
}
