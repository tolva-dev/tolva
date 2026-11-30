import { describe, expect, it } from 'vitest';
import { packagesLockUpdates } from './packages-lock.ts';

const lock = (serilog: string) =>
  JSON.stringify(
    {
      version: 1,
      dependencies: {
        'net8.0': {
          Serilog: { type: 'Direct', requested: `[${serilog}, )`, resolved: serilog },
          App: { type: 'Project', dependencies: { Serilog: `[${serilog}, )` } },
        },
        'net9.0': { Serilog: { type: 'Direct', resolved: serilog } },
      },
    },
    null,
    2,
  );

describe('packagesLockUpdates', () => {
  it('compares the packages each framework resolves in the whole files', () => {
    const file = {
      path: 'src/App/packages.lock.json',
      added: [],
      removed: [],
      base: lock('4.0.0'),
      head: lock('4.1.0'),
    };
    expect(packagesLockUpdates(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['Serilog', '4.0.0', '4.1.0'],
    ]);
  });
});
