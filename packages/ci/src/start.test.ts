import { afterEach, describe, expect, it, vi } from 'vitest';
import { machine } from '@tolva/runtime/storage/storage.fixtures.ts';
import { start } from './start.ts';

const saved = { argv: process.argv, tmp: process.env.TOLVA_TMP };

afterEach(() => {
  process.argv = saved.argv;
  process.exitCode = undefined;
  if (saved.tmp === undefined) delete process.env.TOLVA_TMP;
  else process.env.TOLVA_TMP = saved.tmp;
});

async function started(args: string[]) {
  process.env.TOLVA_TMP = (await machine()).env.TOLVA_TMP;
  process.argv = [process.execPath, 'tolva-ci', ...args];
  const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  await start();
  const code = process.exitCode;
  const output = (spy: typeof stdout) => spy.mock.calls.map(([chunk]) => String(chunk)).join('');
  const result = { code, out: output(stdout), err: output(stderr) };
  vi.restoreAllMocks();
  return result;
}

describe('start', () => {
  it('runs the CI command named on the command line and sets the exit code', async () => {
    const { code, out } = await started(['--version']);
    expect(code).toBe(0);
    expect(out).toMatch(/^\S+\n$/);
  });

  it('writes errors to stderr with a usage exit code', async () => {
    const { code, err } = await started(['no:such-command']);
    expect(code).toBe(2);
    expect(err).toContain('no:such-command');
  });
});
