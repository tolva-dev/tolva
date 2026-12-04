import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export interface Exited {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Runs `count` node processes at once, each importing `module` and awaiting the call
 * `exported(...args, index)`, and resolves with how each exited: real processes, so locks and
 * files are contended the way two tolva commands contend them.
 */
export function concurrently(
  count: number,
  module: URL,
  exported: string,
  args: unknown[],
  env: Record<string, string> = {},
): Promise<Exited[]> {
  return Promise.all(
    Array.from({ length: count }, (_, index) => {
      const call = `(await import(${JSON.stringify(module.href)}))[${JSON.stringify(exported)}]`;
      const script = `await ${call}(...${JSON.stringify([...args, index])});`;
      return exited(['--no-warnings', '--input-type=module', '-e', script], env);
    }),
  );
}

async function exited(args: string[], env: Record<string, string>): Promise<Exited> {
  return run(process.execPath, args, { env: { ...process.env, ...env } }).then(
    ({ stdout, stderr }) => ({ code: 0, stdout, stderr }),
    (error: { code?: number; stdout?: string; stderr?: string }) => ({
      code: typeof error.code === 'number' ? error.code : 1,
      stdout: error.stdout ?? '',
      stderr: error.stderr ?? '',
    }),
  );
}
