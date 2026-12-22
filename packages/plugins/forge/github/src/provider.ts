import { CredentialError, type Credential, type Forge, type RepoRef } from '@tolva/forge';
import type { CredentialSources, ForgeProvider } from '@tolva/plugin';
import { githubAppSetup } from './app-setup.ts';
import { githubForge } from './github.ts';
import { appAuth, type AppAuth } from './github-app.ts';
import { resolveCredential } from './identity.ts';
import { personCredential } from './person.ts';
import { cloneUrl, parseRemote } from './remote.ts';
import { appSettings } from './settings.ts';
import { githubSite } from './site.ts';

const credentialFix =
  'Check forges.github.app in the owner config, or set GH_TOKEN, or run `gh auth login`';

/** The `github` forge: github.com remotes, the GitHub App or a user token, and the REST API. */
export function githubProvider(
  auth: AppAuth = appAuth(),
): ForgeProvider<RepoRef, Credential, Forge> {
  return {
    id: 'github',
    matches: parseRemote,
    credential: (repo, sources) => githubCredential(repo, sources, auth),
    personCredential,
    open: (repo, { identity, token, checkRuns }) =>
      githubForge({ repo, identity, token, ...(checkRuns && { checkRuns }) }),
    site: githubSite,
    cloneUrl,
    appSetup: githubAppSetup(),
    credentialEnvPrefixes: ['GH_', 'GITHUB_', 'TOLVA_APP_'],
  };
}

/** The credential for a repository: the configured GitHub App, or the user token. */
export async function githubCredential(
  repo: RepoRef,
  sources: CredentialSources,
  auth: AppAuth,
): Promise<Credential> {
  try {
    const app = await appSettings(sources);
    return await resolveCredential({ repo, env: sources.env, run: sources.run, app, auth });
  } catch (error) {
    if (error instanceof CredentialError) throw error;
    throw new CredentialError(
      error instanceof Error ? error.message : String(error),
      credentialFix,
    );
  }
}
