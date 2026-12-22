import { describe, expect, it } from 'vitest';
import { gitIn, writeFiles } from '../git/git.fixtures.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { benchMeter, type Shell } from './bench.ts';

const limits = { threshold: 10, noise: 2 };
const file = (value: number) =>
  JSON.stringify({
    version: 1,
    benchmarks: [{ name: 'a', unit: 'ms', value, samples: 3, stddev: 1, better: 'lower' }],
    base: {
      benchmarks: [{ name: 'a', unit: 'ms', value: 1, samples: 3, stddev: 1, better: 'lower' }],
    },
  });

function fakeShell(answers: Record<string, string | undefined>) {
  const ran: string[] = [];
  const shell: Shell = async (command, cwd) => {
    ran.push(`${command}@${cwd}`);
    const stdout = answers[command];
    return { ok: stdout !== undefined, stdout: stdout ?? '', output: stdout ?? 'failed' };
  };
  return { shell, ran };
}

async function repo() {
  const root = await temporaryDirectory('tolva-bench-');
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'a.txt': 'a\n' });
  git('add', '.');
  git('commit', '-qm', 'base');
  return { root, base: git('rev-parse', 'HEAD') };
}

describe('benchMeter', () => {
  it('reads the head benchmarks of the file the command prints', async () => {
    const { shell } = fakeShell({ bench: file(80) });
    const meter = benchMeter('/unused', { base: 'b', command: 'bench', limits, shell });
    expect(await meter.measure('/tree')).toEqual({
      ran: true,
      ok: true,
      benchmarks: [{ name: 'a', unit: 'ms', value: 80, samples: 3, stddev: 1, better: 'lower' }],
      output: file(80),
      limits,
    });
  });

  it.each([
    ['no command', undefined, { ran: false, ok: true }],
    ['a failing command', 'broken', { ran: true, ok: false, output: 'failed' }],
    ['a command printing no file', 'noise', { ran: true, ok: false }],
  ])('reports %s', async (_name, command, expected) => {
    const { shell } = fakeShell({ noise: 'hello' });
    const meter = benchMeter('/unused', { base: 'b', command, limits, shell });
    expect(await meter.measure('/tree')).toMatchObject(expected);
  });

  it('measures the base once, in a worktree of the base, and the head in the work', async () => {
    const { root, base } = await repo();
    const { shell, ran } = fakeShell({ bench: file(100) });
    const probe = benchMeter(root, { base, command: 'bench', limits, shell }).probe(root);
    await probe('base');
    await probe('base');
    await probe('head');
    expect(ran).toHaveLength(2);
    expect(ran[0]).not.toBe(`bench@${root}`);
    expect(ran[1]).toBe(`bench@${root}`);
  });

  it('runs the profile command once at the base, only when one is configured', async () => {
    const { root, base } = await repo();
    const { shell, ran } = fakeShell({ timings: 'parse 10ms' });
    const setup = { base, command: 'bench', limits, shell };
    const meter = benchMeter(root, { ...setup, profile: 'timings' });
    expect([await meter.profile(), await meter.profile()]).toEqual(['parse 10ms', 'parse 10ms']);
    expect(ran).toHaveLength(1);
    expect(await benchMeter(root, setup).profile()).toBeUndefined();
  });
});
