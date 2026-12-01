import { describe, expect, it } from 'vitest';
import { knipIgnores } from './knip-ignores.ts';

const config = {
  ignore: ['src/generated/**'],
  ignoreDependencies: ['lodash'],
  exclude: ['types'],
  rules: { exports: 'off', files: 'error' },
  entry: ['src/main.ts'],
  workspaces: { 'packages/a': { ignoreBinaries: ['make'] } },
};

const listed = [
  'ignore: src/generated/**',
  'ignoreDependencies: lodash',
  'exclude: types',
  'rules.exports: off',
  'workspaces.packages/a.ignoreBinaries: make',
];

describe('knipIgnores', () => {
  it('lists ignores, exclusions, and rules turned off in knip.jsonc', () => {
    const content = `// knip\n${JSON.stringify(config, null, 2)}`;
    expect(knipIgnores.entries(content, 'knip.jsonc')).toEqual(listed);
  });

  it('reads the knip key of package.json', () => {
    const content = JSON.stringify({ name: 'app', knip: config });
    expect(knipIgnores.entries(content, 'package.json')).toEqual(listed);
  });

  it('lists nothing for a package.json without a knip key', () => {
    expect(knipIgnores.entries('{"name":"app"}', 'package.json')).toEqual([]);
  });
});
