/**
 * Where a forge shows a repository on the web, as templates so reports stay plain data: the caller
 * fills in `{ref}`, `{path}`, `{sha}`, `{start}`, `{end}`, `{number}`, and `{id}`.
 */
export interface RepoWeb {
  /** A file at a ref, such as `https://github.com/o/r/blob/{ref}/{path}`. */
  blob: string;
  /** A commit, such as `https://github.com/o/r/commit/{sha}`. */
  commit: string;
  /** The anchor of one line in a blob, such as `#L{start}`. */
  line: string;
  /** The anchor of a line range in a blob, such as `#L{start}-L{end}`. */
  lines: string;
  /** A pull request, such as `https://github.com/o/r/pull/{number}`. */
  pull?: string;
  /** An issue, such as `https://github.com/o/r/issues/{number}`. */
  issue?: string;
  /** A CI run, such as `https://github.com/o/r/actions/runs/{id}`. */
  run?: string;
}

/** What the forge accepts, for writers that have to fit. */
export interface ForgeLimits {
  /** The longest comment body it takes, in characters. */
  commentChars: number;
  /** The most annotations one check run takes, for forges that post check runs. */
  annotations?: number;
}

/** What reports need from the forge besides its API: its name, links, and limits. */
export interface ForgeSite {
  /** The forge's name for messages, such as `GitHub`. */
  name: string;
  web: RepoWeb;
  limits: ForgeLimits;
}
