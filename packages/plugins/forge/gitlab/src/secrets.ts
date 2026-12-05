import { CredentialError } from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import type { GitLabSettings } from './settings.ts';

/** Where one secret is configured: a variable, then `forges.gitlab.<setting>`, then its file. */
export interface SecretPlace {
  variable: string;
  setting: 'token' | 'answerToken' | 'webhookSecret';
  /** Names the secret in errors, as `GitLab token`. */
  what: string;
  fix: string;
}

export interface FoundSecret {
  value: string;
  source: string;
}

/** The secret from its first configured place; undefined when none is configured. */
export async function readSecret(
  sources: CredentialSources,
  settings: GitLabSettings,
  place: SecretPlace,
): Promise<FoundSecret | undefined> {
  const { variable, setting, what, fix } = place;
  const fromEnv = sources.env[variable];
  if (fromEnv) return { value: fromEnv, source: variable };
  const inline = settings[setting];
  if (inline) return { value: inline, source: `forges.gitlab.${setting}` };
  const configured = settings[`${setting}Path`];
  if (!configured) return undefined;
  const path = configured.replace(/^~\//, `${sources.home}/`);
  const read = await sources.readFile(path).catch((error: Error) => {
    throw new CredentialError(`cannot read the ${what} file ${path}: ${error.message}`, fix);
  });
  if (!read.trim()) throw new CredentialError(`the ${what} file ${path} is empty`, fix);
  return { value: read.trim(), source: `forges.gitlab.${setting}Path` };
}
