import { slugOf, type Credential, type Identity, type RepoRef } from '@tolva/forge';
import type { AppAuth, AppSettings } from './github-app.ts';
import { resolveUserToken, type RunCommand } from './token.ts';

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
    const identity: Identity = { kind: 'app', slug: access.slug, installationId: id, bot };
    const fresh = async () => (await auth.access(app, repo)).installation?.token ?? token;
    return described(repo, identity, fresh);
  }
  const user = await resolveUserToken(options.env, options.run);
  const identity: Identity = {
    kind: 'user',
    source: user.source,
    ...(access && { uninstalledApp: access.slug }),
  };
  return described(repo, identity, async () => user.token);
}

export function describeIdentity(identity: Identity, repo: string): string {
  if (identity.kind === 'app')
    return `GitHub App ${identity.slug} (installation ${identity.installationId}) on ${repo}`;
  return `user token from ${identity.source}`;
}

export function described(
  repo: RepoRef,
  identity: Identity,
  token: () => Promise<string>,
): Credential {
  const slug = slugOf(repo);
  const description = describeIdentity(identity, slug);
  const problem = uninstalled(identity, slug, description);
  return { identity, token, description, ...(problem && { problem }) };
}

function uninstalled(identity: Identity, slug: string, description: string) {
  if (identity.kind !== 'user' || !identity.uninstalledApp) return undefined;
  const app = identity.uninstalledApp;
  return {
    detail: `GitHub App ${app} is not installed on ${slug}; acting as the ${description}`,
    fix: `Install the GitHub App ${app} on ${slug}`,
  };
}
