import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitAuthor } from '@tolva/forge';

const run = promisify(execFile);
const maxBuffer = 64 * 1024 * 1024;

/** The author when no forge names one, such as history recorded without a forge. */
export const defaultAuthor: GitAuthor = { name: 'tolva', email: 'tolva@localhost' };

/** Git environment that authors and commits as the given bot, tolva itself by default. */
export function botIdentity(author: GitAuthor = defaultAuthor): Record<string, string> {
  return {
    GIT_AUTHOR_NAME: author.name,
    GIT_AUTHOR_EMAIL: author.email,
    GIT_COMMITTER_NAME: author.name,
    GIT_COMMITTER_EMAIL: author.email,
  };
}

export interface GitOptions {
  input?: string;
  env?: Record<string, string>;
}

export async function git(root: string, args: string[], options: GitOptions = {}): Promise<string> {
  const env = { ...process.env, ...options.env };
  const child = run('git', args, { cwd: root, maxBuffer, encoding: 'utf8', env });
  if (options.input !== undefined) child.child.stdin?.end(options.input);
  return (await child).stdout;
}

/** The raw stdout of a git command, for content that may not be text. */
export async function gitBytes(root: string, args: string[]): Promise<Buffer> {
  const env = { ...process.env };
  return (await run('git', args, { cwd: root, maxBuffer, encoding: 'buffer', env })).stdout;
}

export async function gitOrUndefined(root: string, args: string[]): Promise<string | undefined> {
  return git(root, args).catch(() => undefined);
}
