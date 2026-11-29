import { describe, expect, it } from 'vitest';
import { categories } from './runtime/cli/command.ts';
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
});
