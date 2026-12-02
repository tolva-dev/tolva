import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prebuiltLaunch } from './prebuilt.ts';
import { engine, installed } from './prebuilt.fixtures.ts';

describe('prebuiltLaunch', () => {
  it('starts the platform build directly and the WebAssembly build through the runner', async () => {
    const lookup = await installed({ '@x/engine-linux': {}, '@x/engine-wasm': {} });
    const linux = lookup.locate('@x/engine-linux') ?? '';
    const wasm = lookup.locate('@x/engine-wasm') ?? '';
    expect(await prebuiltLaunch(engine, 'platform', lookup)).toEqual({
      command: join(linux, 'bin/engine'),
      prefix: [],
    });
    expect(await prebuiltLaunch(engine, 'wasm', lookup)).toEqual({
      command: 'node',
      prefix: ['wasi-run.js', join(wasm, 'bin/engine')],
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
