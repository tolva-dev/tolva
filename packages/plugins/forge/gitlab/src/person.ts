import type { RepoRef } from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import {
  checkedSettings,
  credentialOf,
  gitlabCredential,
  type GitLabCredential,
} from './identity.ts';
import { readSecret, type SecretPlace } from './secrets.ts';

const answerPlace: SecretPlace = {
  variable: 'GITLAB_ANSWER_TOKEN',
  setting: 'answerToken',
  what: 'GitLab answer token',
  fix: 'Set GITLAB_ANSWER_TOKEN, or forges.gitlab.answerToken or forges.gitlab.answerTokenPath to your personal access token',
};

/**
 * The owner's personal access token for posting answers, from `GITLAB_ANSWER_TOKEN`, then
 * `forges.gitlab.answerToken`, then `forges.gitlab.answerTokenPath`; without one, the token tolva
 * acts with, which answers only when it is the owner's own.
 */
export async function personCredential(
  repo: RepoRef,
  sources: CredentialSources,
): Promise<GitLabCredential> {
  const settings = checkedSettings(sources.settings, answerPlace.fix);
  const found = await readSecret(sources, settings, answerPlace);
  return found
    ? credentialOf(repo, settings, found, 'answer token')
    : gitlabCredential(repo, sources);
}
