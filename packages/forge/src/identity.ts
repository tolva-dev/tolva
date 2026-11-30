export interface GitAuthor {
  name: string;
  email: string;
}

/** Who tolva acts as on a repository; never carries the credential itself. */
export type Identity =
  | { kind: 'app'; slug: string; installationId: number; bot: GitAuthor }
  | { kind: 'user'; source: string; uninstalledApp?: string };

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

/** A credential could not be resolved; `fix` says what the owner can do about it. */
export class CredentialError extends Error {
  readonly fix: string;

  constructor(message: string, fix: string) {
    super(message);
    this.fix = fix;
  }
}

/** No credential is configured at all; `summary` says what stops working without one. */
export class MissingCredentialError extends CredentialError {
  readonly summary: string;

  constructor(message: string, fix: string, summary: string) {
    super(message, fix);
    this.summary = summary;
  }
}

/** The author for commits tolva makes: the app's bot user, or undefined for the default. */
export function commitAuthor(identity: Identity | undefined): GitAuthor | undefined {
  return identity?.kind === 'app' ? identity.bot : undefined;
}
