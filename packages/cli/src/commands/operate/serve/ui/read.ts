import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { repositoryRoot } from '../../repository-root.ts';

/** What a page read from one command: its result, or why there is none. */
export type Read<T> =
  | { ok: true; result: T }
  | { ok: false; error: string; /** The command does not exist in this build. */ missing: boolean };

export type Reader = Pick<CommandContext, 'invoke' | 'cwd' | 'env' | 'home' | 'config'>;

/** Nothing the page reads is recorded: a page view is not a measurement. */
const quiet = { events: () => undefined };

/** Invokes a command with `--json` and reads its envelope, the same one the API serves. */
export async function readCommand<T>(ctx: Reader, argv: string[], cwd = ctx.cwd): Promise<Read<T>> {
  const [command = '', ...rest] = argv;
  const { output } = await ctx.invoke([command, '--json', ...rest], cwd, quiet);
  const envelope = parsed(output);
  if (envelope && 'result' in envelope && envelope.result !== undefined)
    return { ok: true, result: envelope.result as T };
  const error = envelope?.errors?.[0]?.message ?? output.replace(/^tolva: /, '').trim();
  return { ok: false, error, missing: /^unknown command /.test(error) };
}

/** The same, in the daemon's clone of `repo` (or the working directory when it is that repository). */
export async function readInClone<T>(ctx: Reader, repo: string, argv: string[]): Promise<Read<T>> {
  const root = await repositoryRoot(ctx, repo).catch(() => undefined);
  if (!root) return { ok: false, error: `no clone of ${repo} on this machine`, missing: false };
  return readCommand<T>(ctx, argv, root.root);
}

/** `--repo <repo>` when one is chosen. */
export function repoFlag(repo: string | undefined): string[] {
  return repo ? ['--repo', repo] : [];
}

interface Envelope {
  result?: unknown;
  errors?: { message?: string }[];
}

function parsed(output: string): Envelope | undefined {
  try {
    const value: unknown = JSON.parse(output);
    return typeof value === 'object' && value !== null ? (value as Envelope) : undefined;
  } catch {
    return undefined;
  }
}
