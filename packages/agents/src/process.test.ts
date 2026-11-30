import { describe, expect, it } from 'vitest';
import { runProcess } from './process.ts';
import { agentProcess, processFailure } from './runner.ts';

const node = (script: string, timeoutMs = 5000, env: Record<string, string> = {}) =>
  runProcess({
    command: process.execPath,
    args: ['-e', script],
    cwd: '.',
    stdin: 'hello',
    timeoutMs,
    env,
  });

const shellInGroup = (script: string, timeoutMs: number) =>
  runProcess({
    command: 'sh',
    args: ['-c', script],
    cwd: '.',
    stdin: '',
    timeoutMs,
    env: { PATH: process.env.PATH ?? '' },
    group: true,
  });

describe('runProcess', () => {
  it('pipes stdin, captures output, and enforces the timeout', async () => {
    expect(await node('process.stdin.pipe(process.stdout)')).toMatchObject({
      stdout: 'hello',
      exitCode: 0,
      timedOut: false,
    });
    expect((await node('setTimeout(() => {}, 10000)', 100)).timedOut).toBe(true);
    const missing = await runProcess({
      command: 'tolva-no-such-command',
      args: [],
      cwd: '.',
      stdin: '',
      timeoutMs: 1000,
      env: {},
    });
    expect(missing.stderr).toContain('ENOENT');
  });

  it('ignores input a child exits without reading', async () => {
    const output = await runProcess({
      command: 'true',
      args: [],
      cwd: '.',
      stdin: 'x'.repeat(1 << 20),
      timeoutMs: 5000,
      env: {},
    });
    expect(output.exitCode).toBe(0);
  });

  it.skipIf(process.platform === 'win32')(
    'stops the whole process group on timeout and after the command exits',
    async () => {
      const timedOut = await shellInGroup('sleep 30 & sleep 30', 200);
      expect(timedOut.timedOut).toBe(true);
      const done = await shellInGroup('sleep 30 & echo $!', 5000);
      expect(done).toMatchObject({ exitCode: 0, timedOut: false });
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(() => process.kill(Number(done.stdout.trim()), 0)).toThrow();
    },
  );

  it('spawns the child with nothing but the given environment', async () => {
    const printed = await node('process.stdout.write(JSON.stringify(process.env))', 5000, {
      TOLVA_TEST_ONLY: 'yes',
    });
    const env: unknown = JSON.parse(printed.stdout);
    expect(env).toMatchObject({ TOLVA_TEST_ONLY: 'yes' });
    expect(env).not.toHaveProperty('PATH');
  });
});

describe('agentProcess', () => {
  it('runs the prompt on stdin in the task directory with a default timeout', () => {
    expect(agentProcess('a', ['x'], { cwd: '/w', prompt: 'p' }, {})).toEqual({
      command: 'a',
      args: ['x'],
      cwd: '/w',
      stdin: 'p',
      timeoutMs: 600_000,
      env: {},
    });
  });

  it('names timeouts and non-zero exits', () => {
    const output = { stdout: '', stderr: ' boom ', exitCode: 2, timedOut: false };
    expect(processFailure(output)).toBe('exited with 2: boom');
    expect(processFailure({ ...output, timedOut: true })).toBe('timed out');
    expect(processFailure({ ...output, exitCode: 0 })).toBeUndefined();
  });
});
