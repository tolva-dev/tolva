import type { Forge } from '@tolva/forge';

export type Loop = 'review' | 'land';

export interface PassDependencies {
  repositories: string[];
  loops: Loop[];
  dryRun: boolean;
  clone(slug: string): Promise<string>;
  forgeFor(path: string): Promise<Forge>;
  runCommand(argv: string[], cwd: string): Promise<{ code: number; output: string }>;
  log(event: Record<string, unknown>): void;
  stopping(): boolean;
}

export async function runPass(deps: PassDependencies): Promise<void> {
  for (const slug of deps.repositories) {
    if (deps.stopping()) return;
    await passRepository(slug, deps).catch((error: unknown) =>
      deps.log({
        event: 'error',
        repo: slug,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}

async function passRepository(slug: string, deps: PassDependencies): Promise<void> {
  const path = await deps.clone(slug);
  const pulls = (await (await deps.forgeFor(path)).openPullRequests()).filter(
    (pull) => !pull.draft,
  );
  deps.log({ event: 'pass', repo: slug, pulls: pulls.map((pull) => pull.number) });
  for (const pull of pulls) {
    for (const loop of deps.loops) {
      if (deps.stopping()) return;
      const command = loop === 'review' ? 'stage:review' : 'stage:land';
      const argv = [command, String(pull.number), '--json', ...(deps.dryRun ? ['--dry-run'] : [])];
      const { code, output } = await deps.runCommand(argv, path);
      deps.log({
        event: 'command',
        repo: slug,
        pull: pull.number,
        command,
        code,
        envelope: parse(output),
      });
    }
  }
}

function parse(output: string): unknown {
  try {
    return JSON.parse(output);
  } catch {
    return output;
  }
}
