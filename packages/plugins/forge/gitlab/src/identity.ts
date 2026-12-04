import {
  CredentialError,
  MissingCredentialError,
  slugOf,
  type Credential,
  type RepoRef,
} from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { baseUrlOf } from './remote.ts';
import { gitlabSettings, type GitLabSettings } from './settings.ts';
import { withoutTrailingSlashes } from './site.ts';

/** A credential with the instance it is for, which `open` talks to. */
export interface GitLabCredential extends Credential {
  baseUrl: string;
}

const fix =
  'Set GITLAB_TOKEN, or forges.gitlab.token or forges.gitlab.tokenPath in the owner config';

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
  const settings = checked(sources.settings);
  const { token, source } = await resolveToken(sources, settings);
  const baseUrl = instanceOf(repo, settings);
  const description = `GitLab access token from ${source} on ${slugOf(repo)}`;
  return { identity: { kind: 'user', source }, token: async () => token, description, baseUrl };
}

/** The configured address when it is the remote's instance, else the remote's own. */
export function instanceOf(repo: RepoRef, settings: GitLabSettings): string {
  const remote = baseUrlOf(repo);
  if (!settings.url) return remote;
  const sameHost = new URL(settings.url).hostname === new URL(remote).hostname;
  return sameHost ? withoutTrailingSlashes(settings.url) : remote;
}

async function resolveToken(sources: CredentialSources, settings: GitLabSettings) {
  if (sources.env.GITLAB_TOKEN) return { token: sources.env.GITLAB_TOKEN, source: 'GITLAB_TOKEN' };
  if (settings.token) return { token: settings.token, source: 'forges.gitlab.token' };
  if (!settings.tokenPath) throw new MissingTokenError();
  const path = settings.tokenPath.replace(/^~\//, `${sources.home}/`);
  const token = (await sources.readFile(path).catch(unreadable(path))).trim();
  if (!token) throw new CredentialError(`the GitLab token file ${path} is empty`, fix);
  return { token, source: 'forges.gitlab.tokenPath' };
}

function checked(settings: unknown): GitLabSettings {
  try {
    return gitlabSettings(settings);
  } catch (error) {
    throw new CredentialError(error instanceof Error ? error.message : String(error), fix);
  }
}

function unreadable(path: string) {
  return (error: Error): never => {
    throw new CredentialError(`cannot read the GitLab token file ${path}: ${error.message}`, fix);
  };
}
