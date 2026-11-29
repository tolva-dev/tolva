import type { FileSystem } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { dependabotConfig } from './config.ts';

const filesOf = (files: Record<string, string>): FileSystem => ({
  read: async (path) => files[path],
  glob: async () => Object.keys(files),
});
const npmFirst =
  'version: 2\nupdates:\n  # npm first\n  - package-ecosystem: npm\n    directory: /\n    schedule:\n      interval: daily\n';

describe('dependabot configuration', () => {
  it('lists the package ecosystems of dependabot.yml or dependabot.yaml', async () => {
    expect(await dependabotConfig.covers(filesOf({ '.github/dependabot.yml': npmFirst }))).toEqual({
      path: '.github/dependabot.yml',
      ecosystems: ['npm'],
    });
    const yaml = filesOf({ '.github/dependabot.yaml': 'updates: [' });
    expect(await dependabotConfig.covers(yaml)).toEqual({
      path: '.github/dependabot.yml',
      ecosystems: [],
    });
    expect(await dependabotConfig.covers(filesOf({}))).toBeUndefined();
  });

  it('adds an ecosystem to the existing file, keeping its entries and comments', async () => {
    const fs = filesOf({ '.github/dependabot.yaml': npmFirst });
    const edit = (await dependabotConfig.add?.(fs, 'bundler'))?.[0];
    expect(edit?.path).toBe('.github/dependabot.yaml');
    expect(edit?.content).toContain('# npm first');
    expect(edit?.content).toContain('- package-ecosystem: bundler');
    expect(edit?.content).toContain('interval: weekly');
  });

  it('creates dependabot.yml when there is none', async () => {
    expect(await dependabotConfig.add?.(filesOf({}), 'bundler')).toEqual([
      {
        path: '.github/dependabot.yml',
        content: expect.stringContaining('package-ecosystem: bundler'),
      },
    ]);
  });
});
