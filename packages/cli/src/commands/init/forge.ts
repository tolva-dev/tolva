import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { githubForge, parseRemote, resolveToken, type Forge } from '@tolva/forge';
import { CliError } from '../../errors.ts';
import { git } from '../../git.ts';

const run = promisify(execFile);

export async function originForge(
  root: string,
  env: Record<string, string | undefined>,
): Promise<Forge> {
  const url = (await git(root, ['remote', 'get-url', 'origin'])).trim();
  const repo = parseRemote(url);
  if (!repo) throw new CliError(`origin (${url}) is not a GitHub repository`);
  const token = await resolveToken(env, async (command, args) => (await run(command, args)).stdout);
  return githubForge({ repo, token });
}
