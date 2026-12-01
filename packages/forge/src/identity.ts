import type { GitAuthor, Identity } from '@tolva/plugin';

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

/** The author for commits tolva makes: the app's bot user, the forge's author, or undefined for the default. */
export function commitAuthor(identity: Identity | undefined): GitAuthor | undefined {
  return identity?.kind === 'app' ? identity.bot : identity?.author;
}
