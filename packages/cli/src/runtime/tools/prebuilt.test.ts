import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prebuiltLaunch } from './prebuilt.ts';
import { contentSha256, engine, installed } from './prebuilt.fixtures.ts';

const linuxSha = contentSha256('@x/engine-linux');
const embedded = (sha256: Record<string, string>) => ({ '0.5.0': sha256 });

describe('prebuiltLaunch', () => {
  it('starts the platform build directly and the WebAssembly build through the runner', async () => {
    const lookup = await installed({ '@x/engine-linux': {}, '@x/engine-wasm': {} });
    const linux = lookup.locate('@x/engine-linux') ?? '';
    const wasm = lookup.locate('@x/engine-wasm') ?? '';
    expect(await prebuiltLaunch(engine, 'platform', lookup)).toEqual({
      command: join(linux, 'bin/engine'),
      prefix: [],
      sha256: linuxSha,
    });
    expect(await prebuiltLaunch(engine, 'wasm', lookup)).toEqual({
      command: 'node',
      prefix: ['wasi-run.js', join(wasm, 'bin/engine')],
      sha256: contentSha256('@x/engine-wasm'),
    });
  });

  it.each([
    ['absent', {}],
    ['another version', { '@x/engine-linux': { version: '0.4.0' } }],
    ['a file that fails its checksum', { '@x/engine-linux': { sha256: '00' } }],
    ['a file outside the package', { '@x/engine-linux': { file: '../engine-wasm/bin/engine' } }],
    ['a missing file', { '@x/engine-linux': { file: 'bin/other' } }],
  ])('skips a package that is %s', async (_, packages) => {
    expect(await prebuiltLaunch(engine, 'platform', await installed(packages))).toBeUndefined();
  });

  it('has nothing for a platform without a package', async () => {
    const lookup = { ...(await installed({ '@x/engine-linux': {} })), platform: 'freebsd-x64' };
    expect(await prebuiltLaunch(engine, 'platform', lookup)).toBeUndefined();
  });
});

describe('prebuiltLaunch in a release build', () => {
  it('runs a package whose file has the embedded SHA-256, whatever it declares', async () => {
    const packages = { '@x/engine-linux': { sha256: '00' } };
    const lookup = await installed(packages, embedded({ '@x/engine-linux': linuxSha }));
    expect(await prebuiltLaunch(engine, 'platform', lookup)).toMatchObject({ sha256: linuxSha });
  });

  it.each([
    ['another SHA-256', { '@x/engine-linux': 'ab'.repeat(32) }],
    ['no SHA-256 for the package', { '@x/engine-wasm': 'ab'.repeat(32) }],
  ])('refuses a package when the build embeds %s', async (_, sums) => {
    const lookup = await installed({ '@x/engine-linux': {} }, embedded(sums));
    expect(await prebuiltLaunch(engine, 'platform', lookup)).toBe(
      '@x/engine-linux 0.5.0 does not have the SHA-256 tolva embedded at release; reinstall tolva',
    );
  });

  it('checks the declared SHA-256 of a version the build embeds nothing for', async () => {
    const lookup = await installed({ '@x/engine-linux': {} }, { '0.4.0': {} });
    expect(await prebuiltLaunch(engine, 'platform', lookup)).toMatchObject({ sha256: linuxSha });
  });
});
