import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { javascriptWorkspace } from './workspace.ts';

const manifest = (fields: Record<string, unknown>) => JSON.stringify(fields);

describe('javascriptWorkspace', () => {
  it('reads the members of a pnpm workspace with their dependencies', async () => {
    const fs = memoryFs({
      'pnpm-workspace.yaml': 'packages:\n  - packages/*\n  - "!packages/old"\n',
      'packages/core/package.json': manifest({ name: '@x/core', dependencies: { zod: '^4' } }),
      'packages/cli/package.json': manifest({
        name: '@x/cli',
        dependencies: { '@x/core': 'workspace:*' },
        devDependencies: { vitest: '^4' },
      }),
      'packages/old/package.json': manifest({ name: '@x/old' }),
    });
    expect(await javascriptWorkspace(fs)).toEqual([
      { name: '@x/cli', path: 'packages/cli', dependsOn: ['@x/core', 'vitest'] },
      { name: '@x/core', path: 'packages/core', dependsOn: ['zod'] },
    ]);
  });

  it.each([{ workspaces: ['apps/*'] }, { workspaces: { packages: ['apps/*'] } }])(
    'reads npm and yarn workspaces from package.json: $workspaces',
    async ({ workspaces }) => {
      const fs = memoryFs({
        'package.json': manifest({ workspaces }),
        'apps/web/package.json': manifest({}),
      });
      expect(await javascriptWorkspace(fs)).toEqual([
        { name: 'apps/web', path: 'apps/web', dependsOn: [] },
      ]);
    },
  );

  it('finds nothing without a workspace or with broken manifests', async () => {
    expect(await javascriptWorkspace(memoryFs({ 'package.json': '{' }))).toEqual([]);
    expect(await javascriptWorkspace(memoryFs({ 'pnpm-workspace.yaml': ': [' }))).toEqual([]);
  });
});
