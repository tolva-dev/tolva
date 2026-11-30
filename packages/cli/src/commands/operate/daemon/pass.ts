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
  runCommand(argv: string[], cwd: string): Promise<Ran>;
  log(event: Record<string, unknown>): void;
  stopping(): boolean;
}

export interface Ran {
  code: number;
  output: string;
  /** The run id the command's events carry. */
  run?: string;
  durationMs?: number;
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
      await step(deps, slug, path, [`stage:${loop}`, String(pull.number)], pull.number);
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

async function step(
  deps: PassDependencies,
  slug: string,
  path: string,
  [command, ...args]: string[],
  pull?: number,
) {
  const flags = ['--json', ...(deps.dryRun ? ['--dry-run'] : [])];
  const { output, ...ran } = await deps.runCommand([command ?? '', ...args, ...flags], path);
  deps.log({
    event: 'command',
    repo: slug,
    ...(pull !== undefined && { pull }),
    command,
    args: [...args, ...flags],
    ...ran,
    envelope: parse(output),
  });
}
