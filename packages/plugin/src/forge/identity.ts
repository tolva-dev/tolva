export interface GitAuthor {
  name: string;
  email: string;
}

/** Who tolva acts as on a repository; never carries the credential itself. */
export type Identity =
  | { kind: 'app'; slug: string; installationId: number; bot: GitAuthor }
  | {
      kind: 'user';
      source: string;
      uninstalledApp?: string;
      /** Who commits tolva makes with the person's credential are authored by, on this forge. */
      author?: GitAuthor;
    };

export interface Credential {
  identity: Identity;
  token: () => Promise<string>;
  /** Whether the credential may post check runs: an app granted write access to them. */
  checkRuns?: boolean;
  /** Who the credential acts as on the repository, in words. */
  description: string;
  /** Why the credential is not the configured one, and how the owner fixes it. */
  problem?: { detail: string; fix: string };
}
