import {
  CredentialError,
  MissingCredentialError,
  type Credential,
  type Identity,
} from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { originOf, readUtf8, type Origin } from '../../../runtime/forge/forge.ts';
import { repoCredential } from '../../../runtime/forge/identity.ts';
import { ownerRegistry } from '../../../runtime/plugins.ts';
import type { Registry } from '../../../runtime/registry.ts';
import type { Check } from './index.ts';

export interface IdentityReport {
  check: Check;
  identity?: Identity;
}

export type IdentityProbe = (context: CommandContext) => Promise<IdentityReport>;

const fallbackFix = 'Check the forge credentials in the owner config';

/** Probes who tolva acts as on the origin repository, through the forge that matches it. */
export function originProbe(
  origin: (root: string, forges: Registry['forges']) => Promise<Origin> = originOf,
  credentialOf: typeof repoCredential = repoCredential,
): IdentityProbe {
  return async ({ cwd, env, home, config }) => {
    const matched = await ownerRegistry({ cwd, config })
      .then(({ forges }) => origin(cwd, forges))
      .catch(() => undefined);
    if (!matched)
      return { check: { id: 'identity', status: 'ok', detail: 'no origin on a known forge' } };
    const sources = { env, home, owner: config.owner, readFile: readUtf8 };
    return identityCheck(() => credentialOf(matched.provider, matched.repo, sources));
  };
}

async function identityCheck(credential: () => Promise<Credential>): Promise<IdentityReport> {
  const resolved = await credential().catch((error: Error) => error);
  if (resolved instanceof Error) return { check: unresolved(resolved) };
  return { check: checkOf(resolved), identity: resolved.identity };
}

function checkOf({ description, problem }: Credential): Check {
  if (!problem) return { id: 'identity', status: 'ok', detail: description };
  return { id: 'identity', status: 'problem', detail: problem.detail, fix: problem.fix };
}

function unresolved(error: Error): Check {
  if (error instanceof MissingCredentialError)
    return { id: 'identity', status: 'warning', detail: error.summary, fix: error.fix };
  const fix = error instanceof CredentialError ? error.fix : fallbackFix;
  return { id: 'identity', status: 'problem', detail: error.message, fix };
}
