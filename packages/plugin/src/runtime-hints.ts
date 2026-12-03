import type { FileSystem, RepoFacts } from './contract.ts';

/**
 * What a repository's files alone say about installing, starting, and exercising its app, for
 * `repo:init` to suggest as runtime verification; nothing is run to find out.
 */
export interface RuntimeHinter {
  id: string;
  hints(fs: FileSystem, facts: RepoFacts): Promise<RuntimeHints>;
}

export interface RuntimeHints {
  /** Installs dependencies without running the packages' own install scripts. */
  setup?: string;
  /** Entry point checks, such as a declared command's `--help`. */
  smoke?: { name: string; run: string }[];
  /** Starts the app in the foreground, as the repository declares it. */
  start?: string;
  /** Succeeds once the started app is healthy, as the repository declares it. */
  health?: string;
}
