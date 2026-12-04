/** The `forges.gitlab` section of the owner config. */
export interface GitLabSettings {
  /** The self-managed instance's address, for API calls and links when it differs from the remote's. */
  url?: string;
  /** A personal, group, or project access token. */
  token?: string;
  /** A file holding the token, so the config itself carries no secret. */
  tokenPath?: string;
}

const keys = ['url', 'token', 'tokenPath'] as const;

/** The section as `GitLabSettings`; throws naming the first setting of the wrong shape. */
export function gitlabSettings(settings: unknown): GitLabSettings {
  if (settings === undefined || settings === null) return {};
  if (!isRecord(settings)) throw new Error('forges.gitlab must be a mapping');
  const unknownKey = Object.keys(settings).find(
    (key) => !(keys as readonly string[]).includes(key),
  );
  if (unknownKey) throw new Error(`forges.gitlab.${unknownKey} is not a setting`);
  const invalid = keys.find((key) => settings[key] !== undefined && !nonEmpty(settings[key]));
  if (invalid) throw new Error(`forges.gitlab.${invalid} must be a non-empty string`);
  if (typeof settings.url === 'string' && !/^https?:\/\//.test(settings.url))
    throw new Error('forges.gitlab.url must start with https:// or http://');
  return settings as GitLabSettings;
}

function nonEmpty(value: unknown): boolean {
  return typeof value === 'string' && value !== '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
