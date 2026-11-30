import { CredentialError, type Credential, type RepoRef } from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { described } from './identity.ts';
import type { GitHubSettings } from './settings.ts';
import { MissingTokenError, resolveUserToken } from './token.ts';

const personFix = 'Set GH_TOKEN or run `gh auth login`; comments by the GitHub App never count';

/** The owner's own token for posting answers; the GitHub App is never used, even when configured. */
export async function personCredential(
  repo: RepoRef,
  sources: CredentialSources,
): Promise<Credential> {
  const user = await resolveUserToken(sources.env, sources.run).catch((error: unknown) => {
    throw error instanceof MissingTokenError ? missingPerson(sources) : error;
  });
  return described(repo, { kind: 'user', source: user.source }, async () => user.token);
}

function missingPerson(sources: CredentialSources): CredentialError {
  const app = sources.env.TOLVA_APP_ID ?? (sources.settings as GitHubSettings | undefined)?.app?.id;
  const why = app === undefined ? '' : ` and GitHub App ${app} cannot answer for you`;
  return new CredentialError(`no personal GitHub token to answer with${why}`, personFix);
}
