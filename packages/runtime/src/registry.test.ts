import { describe, expect, it } from 'vitest';
import { builtins } from './builtins/index.ts';
import { entryOf, registryOf } from './registry.ts';

const bot = (id: string) => ({ id, owns: () => false });
const topic = (id: string) => ({
  id,
  options: [{ verb: 'ship' }],
  answeredBy: 'writers' as const,
  default: { verb: 'wait' },
});

const asker = (id: string, topicId: string) => ({ id, topic: topicId, ask: () => [] });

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

  it('merges decision topics in load order and rejects one topic id twice', () => {
    const registry = registryOf([
      { name: 'owner', topics: [topic('owner:release')] },
      { name: 'repo', topics: [topic('repo:license')] },
    ]);
    expect(registry.topics.map((entry) => entry.id)).toEqual(['owner:release', 'repo:license']);
    expect(() =>
      registryOf([
        { name: 'first', topics: [topic('p:release')] },
        { name: 'second', topics: [topic('p:release')] },
      ]),
    ).toThrow('two topics share the id p:release (first and second); rename one in its plugin');
  });

  it.each([
    ['its own topic', 'p:release'],
    ['a built-in topic', 'breach'],
  ])('lets an asker ask %s', (_, id) => {
    const plugin = { name: 'p', topics: [topic('p:release')], asks: [asker('p:ask', id)] };
    expect(registryOf([plugin]).asks.map((entry) => entry.id)).toEqual(['p:ask']);
  });

  it("rejects an asker of another plugin's topic", () => {
    const plugins = [
      { name: 'owner', topics: [topic('owner:release')] },
      { name: 'repo', asks: [asker('repo:ask', 'owner:release')] },
    ];
    expect(() => registryOf(plugins)).toThrow(
      'repo asker repo:ask asks the topic owner:release, which neither repo nor tolva registers',
    );
  });

  it('allows one id in different categories', () => {
    const plugins = [{ name: 'p', bots: [bot('x')], ecosystems: [{ id: 'x' }] }];
    expect(() => registryOf(plugins)).not.toThrow();
  });
});

describe('builtins', () => {
  it('registers the default set', () => {
    const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id);
    expect(ids(builtins.forges)).toEqual(['github', 'gitlab', 'bitbucket']);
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
