import { join } from 'node:path';
import type { CredentialSources } from '@tolva/plugin';
import type { AppSettings } from './github-app.ts';

/** The `forges.github` section of the owner config (formerly `github:`). */
export interface GitHubSettings {
  app?: { id: number | string; privateKeyPath: string };
}

/** App id and private key from TOLVA_APP_* or `forges.github.app` in the owner config, if any. */
export async function appSettings(sources: CredentialSources): Promise<AppSettings | undefined> {
  const { env } = sources;
  const configured = githubSettings(sources.settings).app;
  const id = env.TOLVA_APP_ID ?? configured?.id.toString();
  if (!id) return undefined;
  const path = env.TOLVA_APP_PRIVATE_KEY_PATH ?? configured?.privateKeyPath;
  const privateKey = path && (await readKey(path, sources));
  if (!privateKey)
    throw new Error(
      `GitHub App ${id} has no private key: set forges.github.app.privateKeyPath or TOLVA_APP_PRIVATE_KEY_PATH`,
    );
  return { id, privateKey };
}

/** The section as `GitHubSettings`; throws naming the first setting of the wrong shape. */
export function githubSettings(settings: unknown): GitHubSettings {
  if (settings === undefined || settings === null) return {};
  if (!isRecord(settings)) throw new Error('forges.github must be a mapping');
  const unknownKey = Object.keys(settings).find((key) => key !== 'app');
  if (unknownKey) throw new Error(`forges.github.${unknownKey} is not a setting`);
  if (settings.app === undefined) return {};
  return { app: appOf(settings.app) };
}

function appOf(app: unknown): { id: number | string; privateKeyPath: string } {
  if (!isRecord(app)) throw new Error('forges.github.app must be a mapping');
  const { id, privateKeyPath, ...rest } = app;
  const extra = Object.keys(rest)[0];
  if (extra) throw new Error(`forges.github.app.${extra} is not a setting`);
  const validId =
    (typeof id === 'number' && Number.isInteger(id) && id > 0) ||
    (typeof id === 'string' && id !== '');
  if (!validId)
    throw new Error('forges.github.app.id must be a positive integer or a non-empty string');
  if (typeof privateKeyPath !== 'string' || privateKeyPath === '')
    throw new Error('forges.github.app.privateKeyPath must be a non-empty string');
  return { id: id as number | string, privateKeyPath };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readKey(path: string, { home, readFile }: CredentialSources): Promise<string> {
  const resolved = path.startsWith('~/') ? join(home, path.slice(2)) : path;
  return readFile(resolved).catch((error: Error) => {
    throw new Error(`cannot read the GitHub App private key ${resolved}: ${error.message}`);
  });
}
