import {
  describeIdentity,
  MissingTokenError,
  slugOf,
  type AppAuth,
  type Credential,
  type Identity,
  type RepoRef,
} from '@tolva/forge';
import type { CommandContext } from '../command.ts';
import { originRepo, readUtf8 } from '../forge.ts';
import { repoCredential } from '../identity.ts';
import type { Check } from './doctor.ts';

export interface IdentityReport {
  check: Check;
  identity?: Identity;
}

export type IdentityProbe = (context: CommandContext) => Promise<IdentityReport>;

/** Probes who tolva acts as on the origin repository; the app is reached only when configured. */
export function originProbe(
  auth?: AppAuth,
  originOf: (root: string) => Promise<RepoRef> = originRepo,
  credentialOf: typeof repoCredential = repoCredential,
): IdentityProbe {
  return async ({ cwd, env, home, config }) => {
    const repo = await originOf(cwd).catch(() => undefined);
    if (!repo) return { check: { id: 'identity', status: 'ok', detail: 'no GitHub origin' } };
    const sources = { env, home, owner: config.owner, readFile: readUtf8 };
    return identityCheck(slugOf(repo), () => credentialOf(repo, sources, auth));
  };
}

async function identityCheck(
  repo: string,
  credential: () => Promise<Credential>,
): Promise<IdentityReport> {
  const resolved = await credential().then(
    ({ identity }) => identity,
    (error: Error) => error,
  );
  if (resolved instanceof Error) return { check: unresolved(resolved) };
  return { check: checkOf(resolved, repo), identity: resolved };
}

function checkOf(identity: Identity, repo: string): Check {
  const detail = describeIdentity(identity, repo);
  if (identity.kind === 'app' || !identity.uninstalledApp)
    return { id: 'identity', status: 'ok', detail };
  return {
    id: 'identity',
    status: 'problem',
    detail: `GitHub App ${identity.uninstalledApp} is not installed on ${repo}; acting as the ${detail}`,
    fix: `Install the GitHub App ${identity.uninstalledApp} on ${repo}`,
  };
}

function unresolved(error: Error): Check {
  if (error instanceof MissingTokenError)
    return {
      id: 'identity',
      status: 'warning',
      detail: 'no GitHub credentials; commands that reach GitHub will fail',
      fix: 'Set GH_TOKEN, run `gh auth login`, or configure github.app in the owner config',
    };
  return {
    id: 'identity',
    status: 'problem',
    detail: error.message,
    fix: 'Check github.app in the owner config, or set GH_TOKEN, or run `gh auth login`',
  };
}
