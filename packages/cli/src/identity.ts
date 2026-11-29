import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  appAuth,
  resolveCredential,
  type AppAuth,
  type AppSettings,
  type Credential,
  type RepoRef,
} from '@tolva/forge';
import type { OwnerConfig } from './config.ts';
import { CliError } from './errors.ts';

export interface IdentitySources {
  env: Record<string, string | undefined>;
  home: string;
  owner: OwnerConfig | undefined;
  readFile(path: string): Promise<string>;
}

const run = promisify(execFile);
const sharedAuth = appAuth();

/** The credential for a repository: the configured GitHub App, or the user token. */
export async function repoCredential(
  repo: RepoRef,
  sources: IdentitySources,
  auth: AppAuth = sharedAuth,
): Promise<Credential> {
  const app = await appSettings(sources);
  const runCommand = async (command: string, args: string[]) => (await run(command, args)).stdout;
  return resolveCredential({ repo, env: sources.env, run: runCommand, app, auth });
}

/** App id and private key from TOLVA_APP_* or `github.app` in the owner config, if any. */
export async function appSettings(sources: IdentitySources): Promise<AppSettings | undefined> {
  const { env, owner } = sources;
  const id = env.TOLVA_APP_ID ?? owner?.github?.app?.id.toString();
  if (!id) return undefined;
  const path = env.TOLVA_APP_PRIVATE_KEY_PATH ?? owner?.github?.app?.privateKeyPath;
  const privateKey = path && (await readKey(path, sources));
  if (!privateKey)
    throw new CliError(
      `GitHub App ${id} has no private key: set github.app.privateKeyPath or TOLVA_APP_PRIVATE_KEY_PATH`,
    );
  return { id, privateKey };
}

async function readKey(path: string, { home, readFile }: IdentitySources): Promise<string> {
  const resolved = path.startsWith('~/') ? join(home, path.slice(2)) : path;
  return readFile(resolved).catch((error: Error) => {
    throw new CliError(`cannot read the GitHub App private key ${resolved}: ${error.message}`);
  });
}
