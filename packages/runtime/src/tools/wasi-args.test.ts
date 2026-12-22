import { describe, expect, it } from 'vitest';
import { guestArgs, guestPath, parseWasiArgs } from './wasi-args.ts';

describe('parseWasiArgs', () => {
  it.each([
    [
      ['m.wasm', '--root', '/s/tree'],
      { module: 'm.wasm', args: ['--root', '/s/tree'], dirs: ['/s'] },
    ],
    [['--dir', '/a', '--dir', '/b', 'm.wasm'], { module: 'm.wasm', args: [], dirs: ['/a', '/b'] }],
    [['--dir', '/a'], undefined],
    [[], undefined],
  ])('%j runs %o', (argv, run) => {
    expect(parseWasiArgs(argv, '/s/output')).toEqual(run);
  });
});

describe('guest paths', () => {
  it.each([
    ['/s/tree', '/', '/s/tree'],
    ['C:\\Temp\\s', '\\', '/C/Temp/s'],
  ])('%s is %s inside the module', (host, separator, guest) => {
    expect(guestPath(host, separator)).toBe(guest);
  });

  it('rewrites paths under a preopened directory and leaves the rest', () => {
    expect(guestArgs(['--root', 'C:\\s\\tree', 'C:\\other', '-x'], ['C:\\s'], '\\')).toEqual([
      '--root',
      '/C/s/tree',
      'C:\\other',
      '-x',
    ]);
    expect(guestArgs(['/s/tree', '/sx'], ['/s'], '/')).toEqual(['/s/tree', '/sx']);
  });
});
