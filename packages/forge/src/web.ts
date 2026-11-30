/**
 * Where a forge shows a repository on the web, as templates so reports stay plain data: the caller
 * fills in `{ref}`, `{path}`, `{sha}`, `{start}`, and `{end}`.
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

/** The site part of a forge alone, as plain data a result can carry. */
export function siteOf({ name, web, limits }: ForgeSite): ForgeSite {
  return { name, web, limits };
}
