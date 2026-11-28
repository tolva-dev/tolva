import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const maxBuffer = 64 * 1024 * 1024;

export const botIdentity = {
  GIT_AUTHOR_NAME: 'tolva',
  GIT_AUTHOR_EMAIL: 'tolva@users.noreply.github.com',
  GIT_COMMITTER_NAME: 'tolva',
  GIT_COMMITTER_EMAIL: 'tolva@users.noreply.github.com',
};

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

export async function gitOrUndefined(root: string, args: string[]): Promise<string | undefined> {
  return git(root, args).catch(() => undefined);
}
