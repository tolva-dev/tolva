import { describe, expect, it } from 'vitest';
import { releasesOf, type ToolRequirement } from '../packages/plugin/src/index.ts';
import { builtinPlugins } from '../packages/cli/src/runtime/builtins/index.ts';
import { isExact } from '../packages/cli/src/runtime/tools/resolve.ts';
import {
  builtStatus,
  exitCodeOf,
  outdated,
  pinStatuses,
  pinTable,
  releaseRegistries,
  toolPins,
} from './tool-pins.ts';
import { latestRelease, type Fetch } from './tool-releases.ts';

const plugins = builtinPlugins();
const pins = toolPins(plugins);
const registries = releaseRegistries(plugins);

const respond =
  (bodies: Record<string, unknown>): Fetch =>
  async (url) =>
    url in bodies ? Response.json(bodies[url]) : new Response('', { status: 404 });

const tool = (name: string, version: string): ToolRequirement => ({
  name,
  version,
  launcher: 'npx',
  run: [],
});

describe('built-in tool pins', () => {
  it('finds the tools of every built-in module and provider', () => {
    expect(pins.map((pin) => pin.name)).toEqual(
      expect.arrayContaining(['cargo-machete', 'knip', 'osv-scanner']),
    );
  });

  it.each(pins.map((pin) => [pin.name, pin] as const))(
    '%s is pinned to one exact release',
    (_, pin) => {
      expect(isExact(pin.version)).toBe(true);
    },
  );

  it.each(pins.filter((pin) => !pin.builtFrom).map((pin) => [pin.name, pin] as const))(
    '%s names where its releases are',
    (_, pin) => {
      const releases = releasesOf(pin, registries);
      expect(registries.map((registry) => registry.id)).toContain(releases?.registry);
    },
  );
});

describe('builtStatus', () => {
  it('compares a tool built here with the version of its crate', async () => {
    const engine = pins.find((pin) => pin.builtFrom);
    expect(engine?.builtFrom).toBe('crates/tolva-metrics');
    const status = await builtStatus(engine as ToolRequirement, 'crates/tolva-metrics');
    expect(status).toMatchObject({ source: 'repository:crates/tolva-metrics' });
    expect(outdated(status)).toBe(false);
  });
});

describe('latestRelease', () => {
  it.each([
    ['github', 'https://api.github.com/repos/o/t/releases/latest', { tag_name: 'v1.2.3' }],
    ['npm', 'https://registry.npmjs.org/t/latest', { version: '1.2.3' }],
    ['pypi', 'https://pypi.org/pypi/t/json', { info: { version: '1.2.3' } }],
    ['crates', 'https://crates.io/api/v1/crates/t', { crate: { max_stable_version: '1.2.3' } }],
  ] as const)('reads the latest %s release', async (registry, url, body) => {
    const name = registry === 'github' ? 'o/t' : 't';
    await expect(
      latestRelease({ registry, name }, registries, { fetch: respond({ [url]: body }) }),
    ).resolves.toBe('1.2.3');
  });

  it('fails on an error response', async () => {
    await expect(
      latestRelease({ registry: 'npm', name: 'gone' }, registries, { fetch: respond({}) }),
    ).rejects.toThrow('npm gone: HTTP 404');
  });

  it('fails on a registry no plugin contributes', async () => {
    await expect(
      latestRelease({ registry: 'nowhere', name: 't' }, registries, { fetch: respond({}) }),
    ).rejects.toThrow('no plugin contributes the release registry nowhere');
  });

  it('sends a token only to the registry that reads one', async () => {
    const seen: Record<string, string | undefined> = {};
    const fetch: Fetch = async (url, init) => {
      seen[url] = init?.headers.authorization;
      return Response.json({ tag_name: 'v1', version: '1' });
    };
    const env = { GITHUB_TOKEN: 'secret' };
    await latestRelease({ registry: 'github', name: 'o/t' }, registries, { fetch, env });
    await latestRelease({ registry: 'npm', name: 't' }, registries, { fetch, env });
    expect(Object.values(seen)).toEqual(['Bearer secret', undefined]);
  });
});

describe('pinStatuses', () => {
  const fetch = respond({
    'https://registry.npmjs.org/old/latest': { version: '2.0.0' },
    'https://registry.npmjs.org/new/latest': { version: '1.0.0' },
  });

  it('marks newer releases first and exits 1', async () => {
    const statuses = await pinStatuses([tool('new', '1.0.0'), tool('old', '1.0.0')], registries, {
      fetch,
    });
    expect(pinTable(statuses).split('\n').slice(2)).toEqual([
      '| old | 1.0.0 | npx | npm:old | 2.0.0 | newer release |',
      '| new | 1.0.0 | npx | npm:new | 1.0.0 | current |',
    ]);
    expect(exitCodeOf(statuses)).toBe(1);
  });

  it('exits 2 when a lookup fails and every other pin is current', async () => {
    const statuses = await pinStatuses([tool('new', '1.0.0'), tool('gone', '1.0.0')], registries, {
      fetch,
    });
    expect(exitCodeOf(statuses)).toBe(2);
    expect(pinTable(statuses)).toContain(
      '| gone | 1.0.0 | npx | npm:gone | lookup failed: npm gone: HTTP 404 | unknown |',
    );
  });

  it('exits 0 when every pin is current', async () => {
    expect(exitCodeOf(await pinStatuses([tool('new', '1.0.0')], registries, { fetch }))).toBe(0);
  });
});
