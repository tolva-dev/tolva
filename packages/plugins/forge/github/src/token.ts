import { MissingCredentialError } from '@tolva/forge';

export type RunCommand = (command: string, args: string[]) => Promise<string>;

export type TokenSource = 'GH_TOKEN' | 'GITHUB_TOKEN' | 'gh auth token';

export interface UserToken {
  token: string;
  source: TokenSource;
}

/** No user token is available; the owner has not configured GitHub access. */
export class MissingTokenError extends MissingCredentialError {
  constructor() {
    super(
      'no GitHub token: set GH_TOKEN or GITHUB_TOKEN, or log in with `gh auth login`',
      'Set GH_TOKEN, run `gh auth login`, or configure forges.github.app in the owner config',
      'no GitHub credentials; commands that reach GitHub will fail',
    );
  }
}

export async function resolveToken(
  env: Record<string, string | undefined>,
  run: RunCommand,
): Promise<string> {
  return (await resolveUserToken(env, run)).token;
}

export async function resolveUserToken(
  env: Record<string, string | undefined>,
  run: RunCommand,
): Promise<UserToken> {
  if (env.GH_TOKEN) return { token: env.GH_TOKEN, source: 'GH_TOKEN' };
  if (env.GITHUB_TOKEN) return { token: env.GITHUB_TOKEN, source: 'GITHUB_TOKEN' };
  const fromGh = (await run('gh', ['auth', 'token']).catch(() => '')).trim();
  if (fromGh) return { token: fromGh, source: 'gh auth token' };
  throw new MissingTokenError();
}
