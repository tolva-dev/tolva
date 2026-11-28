import { describe, expect, it } from 'vitest';
import type { Command } from './command.ts';
import { echo, fakeIo } from './io.fixtures.ts';
import { run } from './run.ts';
import { version } from './version.ts';

const commands = [echo as Command];

describe('run', () => {
  it('prints help without arguments', async () => {
    const io = fakeIo();
    expect(await run([], commands, io)).toBe(0);
    expect(io.out[0]).toContain('quality:echo');
    expect(io.out[0]).toContain('Aliases:');
  });

  it('prints the version', async () => {
    const io = fakeIo();
    await run(['--version'], commands, io);
    expect(io.out).toEqual([version]);
  });

  it('lists the commands of a category', async () => {
    const io = fakeIo();
    expect(await run(['quality'], commands, io)).toBe(0);
    expect(io.out[0]).toMatch(/^quality\s+Quality/);
  });

  it('resolves aliases and renders text output with effects', async () => {
    const io = fakeIo();
    expect(await run(['echo', 'a', 'b'], commands, io)).toBe(0);
    expect(io.out[0]).toBe('a b\n\nEffects:\n  done     comment o/r#1');
  });

  it('prints a JSON envelope', async () => {
    const io = fakeIo();
    await run(['quality:echo', '--json', '--dry-run'], commands, io);
    const envelope = JSON.parse(io.out[0] as string);
    expect(envelope.schema).toBe('tolva.quality.echo/v1');
    expect(envelope.result.dryRun).toBe(true);
    expect(envelope.effects[0].applied).toBe(false);
  });

  it('reads --input from a file and from stdin', async () => {
    const fromFile = fakeIo({ 'in.json': '{"a":1}' });
    await run(['echo', '--json', '--input', 'in.json'], commands, fromFile);
    expect(JSON.parse(fromFile.out[0] as string).result.input).toEqual({ a: 1 });
    const fromStdin = fakeIo({}, { readStdin: async () => '[2]' });
    await run(['echo', '--json', '--input', '-'], commands, fromStdin);
    expect(JSON.parse(fromStdin.out[0] as string).result.input).toEqual([2]);
  });

  it('prints command help', async () => {
    const io = fakeIo();
    await run(['echo', '--help'], commands, io);
    expect(io.out[0]).toContain('Usage: tolva quality:echo');
    expect(io.out[0]).toContain('--loud');
  });

  it.each([
    [['nope'], 'unknown command "nope"'],
    [['echo', '--unknown'], "Unknown option '--unknown'"],
    [['echo', '--input', 'missing.json'], 'ENOENT'],
  ])('exits with 2 on %j', async (argv, message) => {
    const io = fakeIo({ 'bad.json': '{' });
    expect(await run(argv, commands, io)).toBe(2);
    expect(io.err[0]).toContain(message);
  });

  it('rejects invalid JSON input', async () => {
    const io = fakeIo({ 'bad.json': '{' });
    expect(await run(['echo', '--input', 'bad.json'], commands, io)).toBe(2);
    expect(io.err[0]).toContain('not valid JSON');
  });

  it('refuses to run with invalid configuration', async () => {
    const io = fakeIo({ '/work/.tolva/config.yml': 'unknown: 1' });
    expect(await run(['echo'], commands, io)).toBe(2);
    expect(io.err[0]).toContain('invalid configuration');
  });
});
