import type { AppAuth, AppSettings, GitAuthor } from './github-app.ts';
import type { RepoRef } from './remote.ts';
import { resolveUserToken, type RunCommand, type TokenSource } from './token.ts';

/** Who tolva acts as on a repository; never carries the credential itself. */
export type Identity =
  | { kind: 'app'; slug: string; installationId: number; bot: GitAuthor }
  | { kind: 'user'; source: TokenSource; uninstalledApp?: string };

export interface Credential {
  identity: Identity;
  token: () => Promise<string>;
}

export interface CredentialOptions {
  repo: RepoRef;
  env: Record<string, string | undefined>;
  run: RunCommand;
  app?: AppSettings | undefined;
  auth: AppAuth;
}

/** Acts as the GitHub App when one is configured and installed, otherwise as the user token. */
export async function resolveCredential(options: CredentialOptions): Promise<Credential> {
  const { app, auth, repo } = options;
  const access = app && (await auth.access(app, repo));
  if (app && access?.installation) {
    const { id, token, bot } = access.installation;
    return {
      identity: { kind: 'app', slug: access.slug, installationId: id, bot },
      token: async () => (await auth.access(app, repo)).installation?.token ?? token,
    };
  }
  const user = await resolveUserToken(options.env, options.run);
  return {
    identity: { kind: 'user', source: user.source, ...(access && { uninstalledApp: access.slug }) },
    token: async () => user.token,
  };
}

/** The author for commits tolva makes: the app's bot user, or undefined for the default. */
export function commitAuthor(identity: Identity | undefined): GitAuthor | undefined {
  return identity?.kind === 'app' ? identity.bot : undefined;
}

export function describeIdentity(identity: Identity, repo: string): string {
  if (identity.kind === 'app')
    return `GitHub App ${identity.slug} (installation ${identity.installationId}) on ${repo}`;
  return `user token from ${identity.source}`;
}
