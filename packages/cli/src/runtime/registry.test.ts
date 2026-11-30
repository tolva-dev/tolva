import { describe, expect, it } from 'vitest';
import { builtins } from './builtins/index.ts';
import { entryOf, registryOf } from './registry.ts';

const bot = (id: string) => ({ id, owns: () => false });

describe('registryOf', () => {
  it('keeps load order within each category', () => {
    const registry = registryOf([
      { name: 'first', bots: [bot('a')] },
      { name: 'second', bots: [bot('b')], ecosystems: [{ id: 'ruby' }] },
    ]);
    expect(registry.bots.map((entry) => entry.id)).toEqual(['a', 'b']);
    expect(registry.ecosystems.map((entry) => entry.id)).toEqual(['ruby']);
    expect(registry.agents).toEqual([]);
    expect(entryOf(registry, 'bots', 'b')).toBe(registry.bots[1]);
    expect(entryOf(registry, 'bots', 'c')).toBeUndefined();
  });

  it('rejects one id twice in a category, naming both plugins', () => {
    expect(() =>
      registryOf([
        { name: 'first', bots: [bot('a')] },
        { name: 'second', bots: [bot('a')] },
      ]),
    ).toThrow('two bots share the id a (first and second); rename one in its plugin');
  });

  it('allows one id in different categories', () => {
    const plugins = [{ name: 'p', bots: [bot('x')], ecosystems: [{ id: 'x' }] }];
    expect(() => registryOf(plugins)).not.toThrow();
  });
});

describe('builtins', () => {
  it('registers the default set', () => {
    const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id);
    expect(ids(builtins.forges)).toEqual(['github']);
    expect(ids(builtins.agents)).toEqual(['claude', 'codex']);
    expect(ids(builtins.reviewers)).toEqual(['coderabbit', 'copilot', 'greptile']);
    expect(ids(builtins.bots)).toEqual(['dependabot', 'renovate']);
    expect(ids(builtins.modules)).toContain('repository');
    expect(builtins.agents.map((runner) => runner.command)).toEqual(['claude', 'codex']);
  });

  it('opens the GitHub forge for GitHub remotes only', () => {
    const [github] = builtins.forges;
    expect(github?.matches('git@github.com:tolva-dev/tolva.git')).toEqual({
      owner: 'tolva-dev',
      name: 'tolva',
    });
    expect(github?.matches('https://gitlab.com/a/b.git')).toBeUndefined();
  });
});
