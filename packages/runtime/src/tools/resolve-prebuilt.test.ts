import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentSha256, engine, installed, type FakePackage } from './prebuilt.fixtures.ts';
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

async function resolve(
  packages: Record<string, FakePackage>,
  versions: Record<string, string>,
  checksums: Record<string, Record<string, string>> = {},
) {
  const lookup = await installed(packages, checksums);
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
    expect(resolved).toEqual({
      command: linux,
      prefix: [],
      sha256: contentSha256('@x/engine-linux'),
    });
  });

  it('refuses a package without the embedded SHA-256 instead of falling through', async () => {
    const embedded = { '0.5.0': { '@x/engine-linux': 'ab'.repeat(32) } };
    const { resolved } = await resolve(both, all, embedded);
    expect(resolved).toBe(
      '@x/engine-linux 0.5.0 does not have the SHA-256 tolva embedded at release; reinstall tolva',
    );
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
    expect(resolved).toEqual({
      command: 'node',
      prefix: ['wasi-run.js', wasm],
      sha256: contentSha256('@x/engine-wasm'),
    });
  });

  it('cannot run without any build, so the module falls back to its other tools', async () => {
    const { resolved } = await resolve({}, { engine: 'engine 0.4.0' });
    expect(resolved).toBe('engine 0.5.0 is not installed (found 0.4.0)');
  });

  it('says a tool without a WebAssembly build cannot run on a WebAssembly-only install', async () => {
    const lookup = await installed({ '@x/engine-wasm': {} });
    const history = { ...engine, prebuilt: { platforms: engine.prebuilt?.platforms ?? {} } };
    const options = { run: machine({ wasm: 'engine 0.5.0' }), env: {}, fetch: false, cwd: '/' };
    expect(await resolveTool(history, { ...options, packages: lookup })).toBe(
      'engine 0.5.0 is not installed for this platform and has no WebAssembly build',
    );
  });
});
