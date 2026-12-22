import type { PushTarget } from '@tolva/forge';
import { git, type GitOptions } from '../git/git.ts';
import type { Pusher } from './perform.ts';

export type RunGit = (root: string, args: string[], options?: GitOptions) => Promise<string>;

/**
 * Pushes from the repository at `root`, whose object store holds commits made in its temporary
 * worktrees, to the forge's push target as its identity, or to origin when the forge names none.
 * The lease makes the push fail instead of overwriting a branch that moved.
 */
export function gitPusher(root: string, run: RunGit = git): Pusher {
  return async ({ branch, commit, lease, target, options = [] }) => {
    const ref = `refs/heads/${branch}`;
    const pushOptions = options.map((option) => `--push-option=${option}`);
    const args = ['push', '--quiet', `--force-with-lease=${ref}:${lease ?? ''}`, ...pushOptions];
    const env = target ? credentialEnv(target) : {};
    try {
      await run(root, [...args, target?.url ?? 'origin', `${commit}:${ref}`], { env });
      return { pushed: true };
    } catch (error) {
      if (!/stale info|rejected/.test(String(error))) throw error;
      return { pushed: false, reason: `${branch} moved since it was read` };
    }
  };
}

/**
 * Git environment whose only credential helper answers with the target's credential, read from
 * the environment of this one git process: the token is in no argument, URL, or config file.
 * Inherited `GIT_CONFIG_*` entries stay ahead of the two this adds.
 */
export function credentialEnv(
  { username, password }: PushTarget,
  inherited: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const first = Number(inherited.GIT_CONFIG_COUNT ?? 0) || 0;
  return {
    GIT_CONFIG_COUNT: String(first + 2),
    [`GIT_CONFIG_KEY_${first}`]: 'credential.helper',
    [`GIT_CONFIG_VALUE_${first}`]: '',
    [`GIT_CONFIG_KEY_${first + 1}`]: 'credential.helper',
    [`GIT_CONFIG_VALUE_${first + 1}`]: credentialHelper,
    GIT_TERMINAL_PROMPT: '0',
    TOLVA_PUSH_USERNAME: username,
    TOLVA_PUSH_PASSWORD: password,
  };
}

const credentialHelper =
  '!f() { test "$1" = get && printf "username=%s\\npassword=%s\\n" ' +
  '"$TOLVA_PUSH_USERNAME" "$TOLVA_PUSH_PASSWORD"; }; f';
