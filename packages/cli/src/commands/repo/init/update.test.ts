import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { runtimeLines, type RuntimeSuggestion } from './runtime-hints.ts';
import { refreshRuntime } from './update.ts';

const help = { name: 'cli help', run: 'node bin/cli.js --help' };
const version = { name: 'version', run: 'node bin/cli.js --version' };
const head = ['# tolva configuration', 'modules: {}'];

function configWith(suggestion: RuntimeSuggestion, tail: string[] = []): string {
  return [...head, ...runtimeLines(suggestion), ...tail, ''].join('\n');
}

function refreshed(config: string, fresh: RuntimeSuggestion) {
  const refresh = refreshRuntime(config, fresh);
  if (refresh.kind !== 'refreshed') throw new Error(`expected a refresh, got ${refresh.kind}`);
  return refresh;
}

describe('refreshRuntime', () => {
  it('adds new smoke checks to the commented block and keeps what it suggested', () => {
    const config = configWith({ setup: 'npm ci --ignore-scripts', smoke: [help] });
    const { content, added } = refreshed(config, { smoke: [help, version] });
    expect(added).toEqual(['version']);
    expect(content).toBe(configWith({ setup: 'npm ci --ignore-scripts', smoke: [help, version] }));
    expect(parse(content)).toEqual({ modules: {} });
  });

  it.each([
    ['nothing new', { setup: 'npm ci --ignore-scripts', smoke: [help] }],
    ['only a different setup', { setup: 'pnpm install', smoke: [] }],
  ])('leaves the config alone for %s', (_, fresh) => {
    const config = configWith({ setup: 'npm ci --ignore-scripts', smoke: [help] });
    expect(refreshRuntime(config, fresh)).toEqual({ kind: 'unchanged' });
  });

  it('keeps uncommented lines as they are and does not suggest what they enable', () => {
    const owner = ['verify:', '  runtime:', '    setup: pnpm install --frozen-lockfile'];
    const config = configWith({ smoke: [help] }, owner);
    const { content } = refreshed(config, { setup: 'pnpm install', smoke: [help, version] });
    expect(content).toContain(owner.join('\n'));
    expect(content).not.toContain('# setup:');
    expect(content).not.toContain('#     setup: pnpm install');
    expect(parse(content)).toEqual({
      modules: {},
      verify: { runtime: { setup: 'pnpm install --frozen-lockfile' } },
    });
  });

  it('drops a suggested check the owner enabled since', () => {
    const owner = [
      'verify:',
      '  runtime:',
      '    smoke:',
      `      - { name: help, run: ${help.run} }`,
    ];
    const config = configWith({ smoke: [help] }, owner);
    const { content } = refreshed(config, { smoke: [version] });
    const commented = content.split('\n').filter((line) => line.startsWith('#     '));
    expect(commented.join('\n')).toContain(version.run);
    expect(commented.join('\n')).not.toContain(help.run);
  });

  it('carries the investigated note over and names what the agent added', () => {
    const config = configWith({ smoke: [help], investigated: ['cli help'] });
    const { content } = refreshed(config, { smoke: [version], investigated: ['version'] });
    expect(content).toContain('declared in files: smoke "cli help", smoke "version".');
  });

  it('appends a block when the owner removed it', () => {
    const config = [...head, ''].join('\n');
    const { content } = refreshed(config, { smoke: [help] });
    expect(content).toBe(configWith({ smoke: [help] }));
  });

  it('reports a config it cannot parse rather than rewriting it', () => {
    expect(refreshRuntime('modules: [\n', { smoke: [help] })).toMatchObject({
      kind: 'unreadable',
    });
  });
});
