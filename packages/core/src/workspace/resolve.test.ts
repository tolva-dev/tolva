import { describe, expect, it } from 'vitest';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import type { Ecosystem, WorkspacePackage } from '../contracts/plugin.ts';
import { resolvePackages } from './resolve.ts';

const detector = (found: WorkspacePackage[]): Ecosystem => ({
  id: 'demo',
  workspacePackages: async () => found,
});

const failing: Ecosystem = {
  id: 'broken',
  workspacePackages: () => Promise.reject(new Error('x')),
};

const fs = memoryFs({
  'packages/a/package.json': '',
  'packages/b/package.json': '',
  'tools/gen/main.go': '',
  'tools/gen/sub/x.go': '',
  'examples/demo/index.ts': '',
});

const detected = detector([
  { name: 'a', path: 'packages/a', dependsOn: ['b', 'zod', 'a'] },
  { name: 'b', path: 'packages/b', dependsOn: [] },
  { name: 'demo', path: 'examples/demo', dependsOn: [] },
]);

describe('resolvePackages', () => {
  it('finds nothing without a packages config', async () => {
    expect(await resolvePackages(fs, [detected], undefined)).toEqual([]);
  });

  it('merges detected and included packages, drops excluded ones, and attaches overrides', async () => {
    const config = {
      include: ['tools/*', 'packages/*'],
      exclude: ['examples/**'],
      overrides: { a: { weights: { security: 'high' as const } }, 'tools/gen': { modules: {} } },
    };
    expect(await resolvePackages(fs, [failing, detected], config)).toEqual([
      { name: 'a', path: 'packages/a', dependsOn: ['b'], overrides: config.overrides.a },
      { name: 'b', path: 'packages/b', dependsOn: [] },
      { name: 'tools/gen', path: 'tools/gen', dependsOn: [], overrides: { modules: {} } },
    ]);
  });

  it('skips detection when asked and keeps names unique', async () => {
    const twins = detector([
      { name: 'x', path: 'one', dependsOn: [] },
      { name: 'x', path: 'two', dependsOn: [] },
      { name: 'root', path: '.', dependsOn: [] },
    ]);
    expect(await resolvePackages(fs, [twins], { detect: false })).toEqual([]);
    expect((await resolvePackages(fs, [twins], {})).map((p) => p.name)).toEqual(['x', 'two']);
  });
});
