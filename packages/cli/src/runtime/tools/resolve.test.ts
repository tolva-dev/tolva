import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import type { ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { isExact, namesVersion, resolveTool } from './resolve.ts';

const lizard: ToolRequirement = { name: 'lizard', version: '1.26.1', launcher: 'uvx', run: [] };
const knip: ToolRequirement = { ...lizard, name: 'knip', version: '5.1.0', launcher: 'npx' };
const osv: ToolRequirement = {
  ...lizard,
  name: 'osv-scanner',
  version: '2.0.2',
  launcher: 'binary',
};

/** A machine whose executables print these version lines; others are not installed. */
function machine(installed: Record<string, string>) {
  const calls: ProcessInput[] = [];
  const run = async (input: ProcessInput): Promise<ProcessOutput> => {
    calls.push(input);
    const stdout = installed[input.command];
    if (stdout === undefined)
      return { stdout: '', stderr: 'ENOENT', exitCode: -2, timedOut: false };
    return { stdout, stderr: '', exitCode: 0, timedOut: false };
  };
  return { calls, run };
}

async function resolve(tool: ToolRequirement, installed: Record<string, string>, fetch = false) {
  const { run } = machine(installed);
  return resolveTool(tool, { run, env: { PATH: '/usr/bin' }, fetch, cwd: '/scratch' });
}

describe('resolveTool', () => {
  it('runs an installed executable whose version matches, from the scratch directory', async () => {
    const { calls, run } = machine({ lizard: '1.26.1\n' });
    const resolved = await resolveTool(lizard, { run, env: {}, fetch: false, cwd: '/scratch' });
    expect(resolved).toEqual({ command: 'lizard', prefix: [] });
    expect(calls[0]).toMatchObject({ command: 'lizard', args: ['--version'], cwd: '/scratch' });
  });

  it.each([
    [
      lizard,
      {},
      false,
      'lizard 1.26.1 is not installed; set tools.fetch: true in the owner config to fetch it',
    ],
    [
      lizard,
      { lizard: '1.17.10' },
      false,
      'lizard 1.26.1 is not installed (found 1.17.10); set tools.fetch: true in the owner config to fetch it',
    ],
    [
      osv,
      { 'osv-scanner': 'osv-scanner version: 1.9.0' },
      true,
      'osv-scanner 2.0.2 is not installed (found 1.9.0)',
    ],
    [lizard, {}, true, 'lizard 1.26.1 is not installed and uvx is not available to fetch it'],
    [
      { ...knip, version: '^5.0.0' },
      { knip: '5.1.0' },
      true,
      'knip ^5.0.0 is not pinned to an exact version',
    ],
  ])('reports why %o cannot run', async (tool, installed, fetch, reason) => {
    expect(await resolve(tool, installed, fetch)).toBe(reason);
  });

  it.each([
    [
      lizard,
      { uvx: 'uv 0.8.16' },
      { command: 'uvx', prefix: ['--from', 'lizard==1.26.1', 'lizard'] },
    ],
    [
      knip,
      { npx: '11.0.0' },
      { command: 'npx', prefix: ['--yes', '--package=knip@5.1.0', '--', 'knip'] },
    ],
    [
      { ...knip, name: 'jscpd', package: '@jscpd/cli', version: '4.0.5' },
      { npx: '11.0.0' },
      { command: 'npx', prefix: ['--yes', '--package=@jscpd/cli@4.0.5', '--', 'jscpd'] },
    ],
  ])(
    'fetches %o through its launcher when the owner allows it',
    async (tool, installed, launch) => {
      expect(await resolve(tool, installed, true)).toEqual(launch);
    },
  );

  it('prefers the installed executable over fetching', async () => {
    expect(await resolve(lizard, { lizard: 'lizard 1.26.1', uvx: 'uv' }, true)).toEqual({
      command: 'lizard',
      prefix: [],
    });
  });
});

describe('versions', () => {
  it.each([
    ['1.26.1', true],
    ['v2.0.2', true],
    ['1.0.0-rc.1', true],
    ['^1.2.0', false],
    ['latest', false],
    ['1.x', false],
  ])('%s is exact: %s', (version, exact) => {
    expect(isExact(version)).toBe(exact);
  });

  it.each([
    ['1.26.1\n', '1.26.1', true],
    ['osv-scanner version: v2.0.2', '2.0.2', true],
    ['1.26.10', '1.26.1', false],
    ['11.26.1', '1.26.1', false],
  ])('%j names %s: %s', (output, version, named) => {
    expect(namesVersion(output, version)).toBe(named);
  });
});
