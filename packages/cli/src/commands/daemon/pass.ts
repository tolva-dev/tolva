import type { Forge } from '@tolva/forge';

export type Loop = 'record' | 'review' | 'revise' | 'land' | 'learn' | 'improve';

const repositoryLoops: Loop[] = ['record', 'learn', 'improve'];

export interface PassDependencies {
  repositories: string[];
  loops: Loop[];
  /** Repositories worked on at once; each repository's commands still run one at a time. */
  jobs: number;
  dryRun: boolean;
  clone(slug: string): Promise<string>;
  forgeFor(path: string): Promise<Forge>;
  runCommand(argv: string[], cwd: string): Promise<{ code: number; output: string }>;
  log(event: Record<string, unknown>): void;
  stopping(): boolean;
}

export async function runPass(deps: PassDependencies): Promise<void> {
  const queue = [...deps.repositories];
  const worker = async (): Promise<void> => {
    const slug = queue.shift();
    if (slug === undefined || deps.stopping()) return;
    await passRepository(slug, deps).catch((error: unknown) =>
      deps.log({
        event: 'error',
        repo: slug,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
    return worker();
  };
  await Promise.all(Array.from({ length: Math.max(1, deps.jobs) }, worker));
}

async function passRepository(slug: string, deps: PassDependencies): Promise<void> {
  const path = await deps.clone(slug);
  const pulls = (await (await deps.forgeFor(path)).openPullRequests()).filter(
    (pull) => !pull.draft,
  );
  deps.log({ event: 'pass', repo: slug, pulls: pulls.map((pull) => pull.number) });
  if (deps.loops.includes('record') && !deps.stopping())
    await step(deps, slug, path, ['quality:record']);
  for (const pull of pulls) {
    for (const loop of deps.loops.filter((each) => !repositoryLoops.includes(each))) {
      if (deps.stopping()) return;
      const command = `stage:${loop}`;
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
  for (const loop of (['learn', 'improve'] as const).filter((each) => deps.loops.includes(each))) {
    if (deps.stopping()) return;
    await step(deps, slug, path, [`stage:${loop}`]);
  }
}

function parse(output: string): unknown {
  try {
    return JSON.parse(output);
  } catch {
    return output;
  }
}

async function step(deps: PassDependencies, slug: string, path: string, command: string[]) {
  const argv = [...command, '--json', ...(deps.dryRun ? ['--dry-run'] : [])];
  const { code, output } = await deps.runCommand(argv, path);
  deps.log({ event: 'command', repo: slug, command: command[0], code, envelope: parse(output) });
}
