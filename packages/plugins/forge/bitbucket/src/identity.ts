import {
  CredentialError,
  MissingCredentialError,
  slugOf,
  type Credential,
  type RepoRef,
} from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { bitbucketSettings, settingsFix as fix, type BitbucketSettings } from './settings.ts';

/** A credential with the account an API token belongs to, when it is one. */
export interface BitbucketCredential extends Credential {
  username?: string;
}

/** No token is configured. */
class MissingTokenError extends MissingCredentialError {
  constructor() {
    const summary = 'no Bitbucket credentials; commands that reach Bitbucket will fail';
    super('no Bitbucket token', fix, summary);
  }
}

/**
 * The token from `BITBUCKET_TOKEN`, then `forges.bitbucket.token`, then `forges.bitbucket.tokenPath`,
 * with the account from `BITBUCKET_USERNAME` or `forges.bitbucket.username` for an API token.
 */
export async function bitbucketCredential(
  repo: RepoRef,
  sources: CredentialSources,
): Promise<BitbucketCredential> {
  const settings = bitbucketSettings(sources.settings);
  const { token, source } = await tokenFrom(sources, settings);
  const username = sources.env.BITBUCKET_USERNAME || settings.username;
  const kind = username ? 'API token' : 'access token';
  return {
    identity: { kind: 'user', source },
    token: async () => token,
    description: `Bitbucket ${kind} from ${source} on ${slugOf(repo)}`,
    ...(username && { username }),
  };
}

async function tokenFrom(sources: CredentialSources, settings: BitbucketSettings) {
  const given = [
    { token: sources.env.BITBUCKET_TOKEN, source: 'BITBUCKET_TOKEN' },
    { token: settings.token, source: 'forges.bitbucket.token' },
  ].find((each) => each.token);
  if (given?.token) return { token: given.token, source: given.source };
  if (!settings.tokenPath) throw new MissingTokenError();
  return {
    token: await tokenFile(sources, settings.tokenPath),
    source: 'forges.bitbucket.tokenPath',
  };
}

/** The token in the file, with `~/` meaning the home directory. */
async function tokenFile({ home, readFile }: CredentialSources, configured: string) {
  const path = configured.startsWith('~/') ? home + configured.slice(1) : configured;
  const text = await readFile(path).then(
    (content) => content,
    (error: Error) =>
      new CredentialError(`cannot read the Bitbucket token file ${path}: ${error.message}`, fix),
  );
  if (text instanceof CredentialError) throw text;
  if (!text.trim()) throw new CredentialError(`the Bitbucket token file ${path} is empty`, fix);
  return text.trim();
}
