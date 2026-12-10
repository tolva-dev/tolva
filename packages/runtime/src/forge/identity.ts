import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { CredentialSources } from '@tolva/core';
import { CredentialError, type Credential, type RepoRef } from '@tolva/forge';
import type { OwnerConfig } from '../config/config.ts';
import { CliError } from '../cli/errors.ts';
import type { Registry } from '../registry.ts';
import { forgeSettings } from './settings.ts';

export interface IdentitySources {
  env: Record<string, string | undefined>;
  home: string;
  owner: OwnerConfig | undefined;
  readFile(path: string): Promise<string>;
}

export type ForgeEntry = Registry['forges'][number];

const run = promisify(execFile);

/** The credential the forge resolves for a repository, from the environment and its `forges.<id>` settings. */
export async function repoCredential(
  provider: ForgeEntry,
  repo: RepoRef,
  sources: IdentitySources,
): Promise<Credential> {
  if (!provider.credential) throw new CliError(`forge ${provider.id} cannot resolve a credential`);
  return provider.credential(repo, credentialSources(provider.id, sources));
}

/** The person's own credential, for answers; refused when the forge resolves an app instead. */
export async function personCredential(
  provider: ForgeEntry,
  repo: RepoRef,
  sources: IdentitySources,
): Promise<Credential> {
  if (!provider.personCredential)
    throw new CliError(`forge ${provider.id} cannot post as a person`);
  const credential = await provider
    .personCredential(repo, credentialSources(provider.id, sources))
    .catch((error: unknown) => {
      throw error instanceof CredentialError
        ? new CliError(`${error.message}: ${error.fix}`)
        : error;
    });
  if (credential.identity.kind === 'app')
    throw new CliError(`forge ${provider.id} offered an app identity, which cannot answer`);
  return credential;
}

/** What a forge reads its credential and other secrets from: the environment and `forges.<id>`. */
export function credentialSources(id: string, sources: IdentitySources): CredentialSources {
  const { env, home, owner, readFile } = sources;
  const settings = forgeSettings(owner, id);
  const runCommand = async (command: string, args: string[]) => (await run(command, args)).stdout;
  return { env, home, settings, readFile, run: runCommand };
}
