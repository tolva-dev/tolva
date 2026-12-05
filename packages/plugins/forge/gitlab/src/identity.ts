import {
  CredentialError,
  MissingCredentialError,
  slugOf,
  type Credential,
  type RepoRef,
} from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { baseUrlOf } from './remote.ts';
import { readSecret, type FoundSecret, type SecretPlace } from './secrets.ts';
import { gitlabSettings, type GitLabSettings } from './settings.ts';
import { withoutTrailingSlashes } from './site.ts';

/** A credential with the instance it is for, which `open` talks to. */
export interface GitLabCredential extends Credential {
  baseUrl: string;
}

const fix =
  'Set GITLAB_TOKEN, or forges.gitlab.token or forges.gitlab.tokenPath in the owner config';

/** Where the access token tolva acts with is configured. */
const tokenPlace: SecretPlace = {
  variable: 'GITLAB_TOKEN',
  setting: 'token',
  what: 'GitLab token',
  fix,
};

/** No access token is configured. */
class MissingTokenError extends MissingCredentialError {
  constructor() {
    super('no GitLab token', fix, 'no GitLab credentials; commands that reach GitLab will fail');
  }
}

/** The access token from `GITLAB_TOKEN`, then `forges.gitlab.token`, then `forges.gitlab.tokenPath`. */
export async function gitlabCredential(
  repo: RepoRef,
  sources: CredentialSources,
): Promise<GitLabCredential> {
  const settings = checkedSettings(sources.settings, fix);
  const found = await readSecret(sources, settings, tokenPlace);
  if (!found) throw new MissingTokenError();
  return credentialOf(repo, settings, found, 'access token');
}

/** The credential a found token gives on the repository's instance. */
export function credentialOf(
  repo: RepoRef,
  settings: GitLabSettings,
  { value, source }: FoundSecret,
  kind: string,
): GitLabCredential {
  const description = `GitLab ${kind} from ${source} on ${slugOf(repo)}`;
  const baseUrl = instanceOf(repo, settings);
  return { identity: { kind: 'user', source }, token: async () => value, description, baseUrl };
}

/** The configured address when it is the remote's instance, else the remote's own. */
export function instanceOf(repo: RepoRef, settings: GitLabSettings): string {
  const remote = baseUrlOf(repo);
  if (!settings.url) return remote;
  const sameHost = new URL(settings.url).hostname === new URL(remote).hostname;
  return sameHost ? withoutTrailingSlashes(settings.url) : remote;
}

/** The `forges.gitlab` section, or a credential error naming the setting of the wrong shape. */
export function checkedSettings(settings: unknown, hint: string): GitLabSettings {
  try {
    return gitlabSettings(settings);
  } catch (error) {
    throw new CredentialError(error instanceof Error ? error.message : String(error), hint);
  }
}
