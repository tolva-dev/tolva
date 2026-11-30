import type { RepoFacts } from '@tolva/core';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { runtimeLines, suggestRuntime } from './runtime-hints.ts';

const facts = (packageManagers: string[]): RepoFacts => ({
  languages: [],
  packageManagers,
  testRunners: [],
  ci: [],
});

const manifest = JSON.stringify({
  name: '@acme/orders',
  bin: './bin/orders.js',
  scripts: { start: 'node server.js' },
});
const dockerfile = [
  'FROM node:24',
  'HEALTHCHECK --interval=5s \\',
  '  CMD curl -fsS http://localhost:3000/health || exit 1',
].join('\n');

async function suggest(files: Record<string, string>, managers: string[]) {
  return suggestRuntime(memoryFs(files), facts(managers), builtins.ecosystems);
}

function uncommented(lines: string[]) {
  const config = lines.filter((line) => line.startsWith('# ')).map((line) => line.slice(2));
  return parse(config.slice(config.indexOf('verify:')).join('\n')) as unknown;
}

describe('suggestRuntime', () => {
  it('suggests an install without scripts, bin help, and start with a declared health check', async () => {
    const suggestion = await suggest({ 'package.json': manifest, Dockerfile: dockerfile }, [
      'pnpm',
      'docker',
    ]);
    expect(suggestion).toEqual({
      setup: 'pnpm install --frozen-lockfile --ignore-scripts',
      smoke: [
        { name: 'orders --help', run: 'node ./bin/orders.js --help' },
        {
          name: 'start and health',
          run: 'pnpm start & sleep 5; curl -fsS http://localhost:3000/health',
        },
      ],
    });
  });

  it('suggests no start check without a declared health check', async () => {
    const bins = JSON.stringify({ bin: { a: 'a.js', 'b c': 'b.js' }, scripts: { start: 'x' } });
    expect(await suggest({ 'package.json': bins }, ['npm'])).toEqual({
      setup: 'npm ci --ignore-scripts',
      smoke: [{ name: 'a --help', run: 'node a.js --help' }],
    });
  });

  it.each([
    [{ 'go.mod': 'module x' }, ['gomod'], 'go mod download'],
    [{ 'Cargo.lock': '' }, ['cargo'], 'cargo fetch --locked'],
    [
      { 'package.json': '{}', '.yarnrc.yml': '' },
      ['yarn'],
      'yarn install --immutable --mode=skip-build',
    ],
    [
      { 'package.json': '{}', 'go.mod': '' },
      ['npm', 'gomod'],
      'npm ci --ignore-scripts && go mod download',
    ],
  ])('chains the setups the files declare (%o)', async (files, managers, setup) => {
    expect((await suggest(files, managers)).setup).toBe(setup);
  });
});

describe('runtimeLines', () => {
  it('keeps every suggestion commented out and parses once uncommented', () => {
    const lines = runtimeLines({
      setup: 'npm ci --ignore-scripts',
      smoke: [{ name: 'a', run: 'a' }],
    });
    expect(lines.every((line) => line === '' || line.startsWith('#'))).toBe(true);
    expect(lines.join('\n')).toContain("execute the\n# repository's own code");
    expect(uncommented(lines)).toEqual({
      verify: { runtime: { setup: 'npm ci --ignore-scripts', smoke: [{ name: 'a', run: 'a' }] } },
    });
  });

  it('leaves guidance when nothing is detected', () => {
    const text = runtimeLines({ smoke: [] }).join('\n');
    expect(text).toContain('#     # setup: a command installing dependencies');
    expect(text).toContain('#     # smoke: [{ name: cli help');
  });
});
