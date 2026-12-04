import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../cli/command.ts';
import { fetchAllowed, registryLookupsOff, toolsAt } from './local.ts';

describe('fetchAllowed', () => {
  it.each([
    [{}, false, false],
    [{ fetch: true }, false, true],
    [{ fetch: true }, true, false],
    [{ fetchInCi: true }, false, false],
    [{ fetchInCi: true }, true, true],
  ])('owner tools %o with --ci %s fetches: %s', (tools, ci, expected) => {
    const config = { repo: undefined, owner: { tools }, issues: [] };
    expect(fetchAllowed({ config, values: { ci } })).toBe(expected);
  });
});

describe('registryLookupsOff', () => {
  it.each([
    [{}, false],
    [{ registryLookups: true }, false],
    [{ registryLookups: false }, true],
  ])('owner tools %o turns registry lookups off: %s', (tools, off) => {
    const config = { repo: undefined, owner: { tools }, issues: [] };
    expect(registryLookupsOff({ config }) !== undefined).toBe(off);
  });
});

describe('toolsAt', () => {
  const context = (home: string, tools: object) =>
    ({
      ...{ cwd: '/repo', env: {}, home, values: {} },
      config: { repo: undefined, owner: { tools }, issues: [] },
    }) as unknown as CommandContext;

  it('says why releases are off when the owner turned registry lookups off', () => {
    const tools = toolsAt(context('/home/off', { registryLookups: false }), '/repo');
    expect(tools.releases).toBeUndefined();
    expect(tools.releasesOff).toContain('tools.registryLookups: false');
  });

  it('shares one release lookup per cache directory', () => {
    const first = toolsAt(context('/home/a', { registryBudgetSeconds: 5 }), '/repo').releases;
    const again = toolsAt(context('/home/a', {}), '/elsewhere').releases;
    const other = toolsAt(context('/home/b', {}), '/repo').releases;
    expect(first).toBeDefined();
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });
});
