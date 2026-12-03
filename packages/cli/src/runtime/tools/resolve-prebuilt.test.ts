import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { engine, installed, type FakePackage } from './prebuilt.fixtures.ts';
import { resolveTool } from './resolve.ts';

/** The build a command starts: the platform package, the WebAssembly one, or the PATH's. */
function buildOf(command: string): string {
  if (command === 'node') return 'wasm';
  return command.includes('engine-linux') ? 'linux' : command;
}

/** A machine where these builds print a version; the others are not installed. */
function machine(versions: Record<string, string>) {
  return async (input: ProcessInput): Promise<ProcessOutput> => {
    const stdout = versions[buildOf(input.command)];
    if (stdout === undefined)
      return { stdout: '', stderr: 'ENOENT', exitCode: -2, timedOut: false };
    return { stdout, stderr: '', exitCode: 0, timedOut: false };
  };
}

async function resolve(packages: Record<string, FakePackage>, versions: Record<string, string>) {
  const lookup = await installed(packages);
  const resolved = await resolveTool(engine, {
    run: machine(versions),
    env: {},
    fetch: false,
    cwd: '/scratch',
    packages: lookup,
  });
  const linux = join(lookup.locate('@x/engine-linux') ?? '', 'bin/engine');
  const wasm = join(lookup.locate('@x/engine-wasm') ?? '', 'bin/engine');
  return { resolved, linux, wasm };
}

const both = { '@x/engine-linux': {}, '@x/engine-wasm': {} };
const all = { linux: 'engine 0.5.0', engine: 'engine 0.5.0', wasm: 'engine 0.5.0' };

describe('resolveTool with prebuilt packages', () => {
  it('prefers the platform package over the PATH and the WebAssembly build', async () => {
    const { resolved, linux } = await resolve(both, all);
    expect(resolved).toEqual({ command: linux, prefix: [] });
  });

  it.each([
    ['is absent', { '@x/engine-wasm': {} }, all],
    ['is another version', { ...both, '@x/engine-linux': { version: '0.4.0' } }, all],
    ['fails its checksum', { ...both, '@x/engine-linux': { sha256: '00' } }, all],
    ['does not run here', both, { ...all, linux: undefined }],
  ])('runs the PATH executable when the platform package %s', async (_, packages, versions) => {
    const { resolved } = await resolve(packages, versions as Record<string, string>);
    expect(resolved).toEqual({ command: 'engine', prefix: [] });
  });

  it('falls back to the WebAssembly build without a matching executable', async () => {
    const versions = { engine: 'engine 0.4.0', wasm: 'engine 0.5.0' };
    const { resolved, wasm } = await resolve({ '@x/engine-wasm': {} }, versions);
    expect(resolved).toEqual({ command: 'node', prefix: ['wasi-run.js', wasm] });
  });

  it('cannot run without any build, so the module falls back to its other tools', async () => {
    const { resolved } = await resolve({}, { engine: 'engine 0.4.0' });
    expect(resolved).toBe('engine 0.5.0 is not installed (found 0.4.0)');
  });
});
