export type RunCommand = (command: string, args: string[]) => Promise<string>;

export async function resolveToken(
  env: Record<string, string | undefined>,
  run: RunCommand,
): Promise<string> {
  const fromEnv = env.GH_TOKEN ?? env.GITHUB_TOKEN;
  if (fromEnv) return fromEnv;
  const fromGh = (await run('gh', ['auth', 'token']).catch(() => '')).trim();
  if (fromGh) return fromGh;
  throw new Error('no GitHub token: set GH_TOKEN or GITHUB_TOKEN, or log in with `gh auth login`');
}
