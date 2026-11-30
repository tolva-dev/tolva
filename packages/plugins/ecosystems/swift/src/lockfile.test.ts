import { describe, expect, it } from 'vitest';
import { resolvedPackages } from './lockfile.ts';

const pin = (identity: string, state: object) => ({ identity, kind: 'remoteSourceControl', state });

describe('resolvedPackages', () => {
  it.each([
    [
      'format 2 and 3',
      {
        version: 3,
        pins: [
          pin('swift-argument-parser', { revision: 'a1', version: '1.5.0' }),
          pin('swift-nio', { branch: 'main', revision: 'b2', version: null }),
        ],
      },
      [{ name: 'swift-argument-parser', version: '1.5.0' }],
    ],
    [
      'format 1',
      {
        version: 1,
        object: {
          pins: [{ package: 'Alamofire', state: { revision: 'c3', version: '5.9.1' } }],
        },
      },
      [{ name: 'Alamofire', version: '5.9.1' }],
    ],
    ['an empty file', {}, []],
  ])('reads %s', (_name, resolved, expected) => {
    expect(resolvedPackages(JSON.stringify(resolved))).toEqual(expected);
  });

  it('reads nothing from a file that is not JSON', () => {
    expect(resolvedPackages('<<<<<<< HEAD')).toEqual([]);
  });
});
