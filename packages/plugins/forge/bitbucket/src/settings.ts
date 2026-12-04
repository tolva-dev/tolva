import { CredentialError } from '@tolva/forge';

/** The `forges.bitbucket` section of the owner config. */
export interface BitbucketSettings {
  /** A repository, project, or workspace access token, or an API token with `username`. */
  token?: string;
  /** A file holding the token, so the config itself carries no secret. */
  tokenPath?: string;
  /** For an API token or app password: the account it belongs to, sent with it as Basic auth. */
  username?: string;
}

export const settingsFix =
  'Set BITBUCKET_TOKEN, or forges.bitbucket.token or forges.bitbucket.tokenPath in the owner config';

const names: readonly string[] = ['token', 'tokenPath', 'username'];

/** The section as `BitbucketSettings`; a credential error names the first setting of the wrong shape. */
export function bitbucketSettings(section: unknown): BitbucketSettings {
  if (section === undefined || section === null) return {};
  if (typeof section !== 'object' || Array.isArray(section))
    throw new CredentialError('forges.bitbucket must be a mapping', settingsFix);
  const problem = Object.entries(section).map(problemOf).find(Boolean);
  if (problem) throw new CredentialError(`forges.bitbucket.${problem}`, settingsFix);
  return section as BitbucketSettings;
}

function problemOf([name, value]: [string, unknown]): string | undefined {
  if (!names.includes(name)) return `${name} is not a setting`;
  const fine = value === undefined || (typeof value === 'string' && value.length > 0);
  return fine ? undefined : `${name} must be a non-empty string`;
}
