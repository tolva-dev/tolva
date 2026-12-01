import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseUnifiedDiff, transitionFindings, type IsTestFile } from '@tolva/core';
import { git } from '../../../runtime/git/git.ts';

const sh = promisify(execFile);

export interface TestRun {
  ok: boolean;
  output: string;
}

export async function runTests(path: string, command: string): Promise<TestRun> {
  return sh('sh', ['-c', command], { cwd: path, maxBuffer: 64 * 1024 * 1024 }).then(
    ({ stdout, stderr }) => ({ ok: true, output: `${stdout}${stderr}` }),
    (error: { stdout?: string; stderr?: string; message: string }) => ({
      ok: false,
      output: `${error.stdout ?? ''}${error.stderr ?? ''}` || error.message,
    }),
  );
}

/** Refuses agent changes that remove assertions or skip tests, so a repair never weakens the tests. */
export async function tampering(path: string, isTest: IsTestFile): Promise<string | undefined> {
  const diff = await git(path, ['diff', '--no-color', 'HEAD']);
  const found = transitionFindings(parseUnifiedDiff(diff), null, isTest).filter(
    (f) => f.check === 'test-tampering',
  );
  return found.length > 0 ? found.map((f) => `${f.path}: ${f.message}`).join('; ') : undefined;
}

export async function leftoverMarkers(path: string, files: string[]): Promise<string[]> {
  const hits = await Promise.all(
    files.map(async (file) =>
      (await git(path, ['grep', '-n', '-e', '^<<<<<<< ', '--', file]).catch(() => ''))
        ? file
        : undefined,
    ),
  );
  return hits.filter((file): file is string => file !== undefined);
}
