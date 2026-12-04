import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { temporaryDirectory } from '../temporary.fixtures.ts';

/** A WASI command whose `_start` calls `proc_exit(7)`. */
const exitsWithSeven = Uint8Array.from([
  ...[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00],
  ...[0x01, 0x08, 0x02, 0x60, 0x01, 0x7f, 0x00, 0x60, 0x00, 0x00],
  ...[0x02, 0x24, 0x01, 0x16, ...Buffer.from('wasi_snapshot_preview1')],
  ...[0x09, ...Buffer.from('proc_exit'), 0x00, 0x00],
  ...[0x03, 0x02, 0x01, 0x01],
  ...[0x05, 0x03, 0x01, 0x00, 0x01],
  ...[0x07, 0x13, 0x02, 0x06, ...Buffer.from('_start'), 0x00, 0x01],
  ...[0x06, ...Buffer.from('memory'), 0x02, 0x00],
  ...[0x0a, 0x08, 0x01, 0x06, 0x00, 0x41, 0x07, 0x10, 0x00, 0x0b],
]);

const runner = fileURLToPath(new URL('./wasi-run.ts', import.meta.url));

/** Imports the runner in this process with `args` as its command line; returns the exit code it set. */
async function runInProcess(args: string[]) {
  const { argv, exitCode } = process;
  process.argv = [process.execPath, runner, ...args];
  vi.resetModules();
  try {
    await import('./wasi-run.ts');
    return process.exitCode;
  } finally {
    process.argv = argv;
    process.exitCode = exitCode;
  }
}

describe('wasi-run', () => {
  it('runs the module as its own process and exits with its code', async () => {
    const dir = await temporaryDirectory('tolva-wasi-');
    await writeFile(join(dir, 'exit.wasm'), exitsWithSeven);
    const run = spawnSync(process.execPath, ['--no-warnings', runner, join(dir, 'exit.wasm')]);
    expect(run.status).toBe(7);
  });

  it('prints its usage without a module', () => {
    const run = spawnSync(process.execPath, ['--no-warnings', runner], { encoding: 'utf8' });
    expect([run.status, run.stderr]).toEqual([2, expect.stringContaining('usage: wasi-run')]);
  });

  it('sets the module exit code when imported in-process', async () => {
    const dir = await temporaryDirectory('tolva-wasi-');
    await writeFile(join(dir, 'exit.wasm'), exitsWithSeven);
    expect(await runInProcess(['--dir', dir, join(dir, 'exit.wasm')])).toBe(7);
  });

  it('sets exit code 2 and writes its usage in-process without a module', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    try {
      expect(await runInProcess([])).toBe(2);
      expect(stderr).toHaveBeenCalledWith(expect.stringContaining('usage: wasi-run'));
    } finally {
      stderr.mockRestore();
    }
  });
});
