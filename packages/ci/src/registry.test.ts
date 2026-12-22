import { describe, expect, it } from 'vitest';
import type { Command } from '@tolva/runtime/cli/command.ts';
import { commandSpecs } from './command-specs.ts';
import { commands } from './registry.ts';

describe('registry', () => {
  it('lists every CI command once, in the order of its specs', () => {
    expect(commands.map((command) => command.name)).toEqual(Object.keys(commandSpecs));
  });

  it('describes every command as its module defines it', async () => {
    const loaded = await Promise.all(commands.map((command) => command.load()));
    expect(commands.map(specOf)).toEqual(loaded.map(specOf));
  }, 60_000);
});

function specOf({ name, aliases, scope, summary, options, acceptsConfigIssues }: Command) {
  return { name, aliases, scope, summary, options, acceptsConfigIssues };
}
