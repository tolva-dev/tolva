import type { Command } from '@tolva/runtime/cli/command.ts';
import type { Forge } from '@tolva/forge';
import { vi } from 'vitest';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { fakeForge } from '@tolva/runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '@tolva/runtime/git/git.fixtures.ts';

/** A feature file's text with the status and claims given. */
export function featureText(id: string, status: string, claims: readonly string[]): string {
  const lines = claims.map((claim) => `- ${claim}`).join('\n');
  return `---\nid: ${id}\nstatus: ${status}\n---\n# ${id}\n\n## Claims\n\n${lines}\n`;
}

/** A repository with a remote and a forge that pushes to it, as the writer does. */
export async function pushingRepository(
  files: Record<string, string>,
  overrides: Partial<Forge> = {},
) {
  const repository = await repositoryWithRemote(files);
  const target = { url: repository.remote, username: 'x-access-token', password: 'token' };
  const forge = fakeForge({ pushTarget: vi.fn(async () => target), ...overrides });
  return { ...repository, forge };
}

/** Runs one feature command in `root` and returns its exit code and output. */
export async function runIn(root: string, command: Command, argv: string[]) {
  const io = fakeIo({}, { cwd: root });
  const code = await run(argv, [command] as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}
