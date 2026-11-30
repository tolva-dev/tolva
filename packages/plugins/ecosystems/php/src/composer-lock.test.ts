import { describe, expect, it } from 'vitest';
import { lockedUpdates } from './composer-lock.ts';

const lock = (console: string, phpunit: string) =>
  JSON.stringify(
    {
      'content-hash': console,
      packages: [
        {
          name: 'symfony/console',
          version: console,
          source: { reference: console },
          authors: [{ name: 'Fabien Potencier' }],
        },
      ],
      'packages-dev': [{ name: 'phpunit/phpunit', version: phpunit }],
    },
    null,
    4,
  );

describe('lockedUpdates', () => {
  it('compares the packages and dev packages of the whole files', () => {
    const file = {
      path: 'composer.lock',
      added: [],
      removed: [],
      base: lock('v7.1.5', '11.4.0'),
      head: lock('v7.1.6', '11.4.0'),
    };
    expect(lockedUpdates(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['symfony/console', 'v7.1.5', 'v7.1.6'],
    ]);
  });
});
