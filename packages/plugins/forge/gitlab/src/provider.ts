import type { Credential, Forge, RepoRef } from '@tolva/forge';
import type { ForgeProvider } from '@tolva/plugin';
import { gitlabForge } from './gitlab.ts';
import { gitlabCredential, type GitLabCredential } from './identity.ts';
import { personCredential } from './person.ts';
import { baseUrlOf, knownHosts, parseRemote } from './remote.ts';
import { gitlabWebhook } from './webhook.ts';
import { gitlabSite } from './site.ts';

/**
 * The `gitlab` forge: gitlab.com and self-managed remotes, an access token, and the REST API v4.
 * The hosts it recognizes besides gitlab.com and `gitlab.*` come from `GITLAB_HOST`.
 */
export function gitlabProvider(
  hosts: readonly string[] = knownHosts(process.env),
): ForgeProvider<RepoRef, Credential, Forge> {
  return {
    id: 'gitlab',
    matches: (remote) => parseRemote(remote, hosts),
    credential: gitlabCredential,
    personCredential,
    open: (repo, credential) =>
      gitlabForge({
        repo,
        identity: credential.identity,
        token: credential.token,
        baseUrl: (credential as Partial<GitLabCredential>).baseUrl ?? baseUrlOf(repo),
      }),
    site: (repo) => gitlabSite(baseUrlOf(repo), repo),
    credentialEnvPrefixes: ['GITLAB_', 'CI_JOB_TOKEN'],
    webhook: gitlabWebhook(hosts),
  };
}
