import { join } from 'node:path';
import type { CredentialSources } from '@tolva/plugin';
import type { AppSettings } from './github-app.ts';

/** The `github:` section of the owner config, as the cli validated it. */
export interface GitHubSettings {
  app?: { id: number | string; privateKeyPath: string };
}

/** App id and private key from TOLVA_APP_* or `github.app` in the owner config, if any. */
export async function appSettings(sources: CredentialSources): Promise<AppSettings | undefined> {
  const { env } = sources;
  const configured = (sources.settings as GitHubSettings | undefined)?.app;
  const id = env.TOLVA_APP_ID ?? configured?.id.toString();
  if (!id) return undefined;
  const path = env.TOLVA_APP_PRIVATE_KEY_PATH ?? configured?.privateKeyPath;
  const privateKey = path && (await readKey(path, sources));
  if (!privateKey)
    throw new Error(
      `GitHub App ${id} has no private key: set github.app.privateKeyPath or TOLVA_APP_PRIVATE_KEY_PATH`,
    );
  return { id, privateKey };
}

async function readKey(path: string, { home, readFile }: CredentialSources): Promise<string> {
  const resolved = path.startsWith('~/') ? join(home, path.slice(2)) : path;
  return readFile(resolved).catch((error: Error) => {
    throw new Error(`cannot read the GitHub App private key ${resolved}: ${error.message}`);
  });
}
