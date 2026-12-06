import { describe, expect, it } from 'vitest';
import { categories, type Command } from '@tolva/runtime/cli/command.ts';
import type { LazyCommand } from '@tolva/runtime/cli/lazy.ts';
import { commands } from './registry.ts';

describe('registry', () => {
  const names = commands.flatMap((command) => [command.name, ...command.aliases]);

  it('has unique names and aliases', () => {
    expect(new Set(names).size).toBe(names.length);
  });

  it('never uses a category name as an alias', () => {
    const aliases = commands.flatMap((command) => command.aliases);
    expect(aliases.filter((alias) => Object.hasOwn(categories, alias))).toEqual([]);
  });

  it('describes every command as its module defines it', async () => {
    const loaded = await Promise.all(commands.map((command) => (command as LazyCommand).load()));
    expect(commands.map(specOf)).toEqual(loaded.map(specOf));
  }, 60_000);
});

function specOf({ name, aliases, scope, summary, options, acceptsConfigIssues }: Command) {
  return { name, aliases, scope, summary, options, acceptsConfigIssues };
}
