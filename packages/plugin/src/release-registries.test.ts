import { describe, expect, it } from 'vitest';
import { jsonField, jsonReleaseRegistry, releasesOf } from './release-registries.ts';
import type { ToolRequirement } from './tools.ts';

const packages = jsonReleaseRegistry(
  {
    id: 'packages',
    url: (name) => `https://packages.test/${name}`,
    version: (body) => jsonField(body, 'v'),
  },
  'npx',
);

const tool = (overrides: Partial<ToolRequirement>): ToolRequirement => ({
  name: 't',
  version: '1.0.0',
  launcher: 'npx',
  run: [],
  ...overrides,
});

describe('releasesOf', () => {
  it.each([
    [
      'its own releases',
      tool({ releases: { registry: 'forge', name: 'o/t' } }),
      { registry: 'forge', name: 'o/t' },
    ],
    ['the registry of its launcher', tool({}), { registry: 'packages', name: 't' }],
    [
      'the package its launcher fetches',
      tool({ package: '@s/t' }),
      { registry: 'packages', name: '@s/t' },
    ],
    ['nothing for a launcher no registry serves', tool({ launcher: 'binary' }), undefined],
  ])('names %s', (_, requirement, expected) => {
    expect(releasesOf(requirement, [packages])).toEqual(expected);
  });
});

describe('jsonReleaseRegistry', () => {
  const lookup = (body: unknown, status = 200) => ({
    fetch: async () => Response.json(body, { status }),
    env: {},
  });

  it('reads the version without a leading v', async () => {
    await expect(packages.latest('t', lookup({ v: 'v2.0.1' }))).resolves.toBe('2.0.1');
  });

  it.each([
    [{}, 200, 'packages t: no version in the response'],
    [{}, 404, 'packages t: HTTP 404'],
  ])('fails on %j with status %i', async (body, status, message) => {
    await expect(packages.latest('t', lookup(body, status))).rejects.toThrow(message);
  });
});
