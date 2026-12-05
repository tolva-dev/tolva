import type { WebhookIntake } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import type { Registry } from '../../../runtime/registry.ts';
import { readyIntakes, webhookAddress } from './webhook-intakes.ts';

const sources = { env: {}, home: '/h', owner: undefined, readFile: async () => '' };

function forge(id: string, secret: string | undefined) {
  const webhook = { secret: async () => secret } as unknown as WebhookIntake;
  return { id, webhook } as unknown as Registry['forges'][number];
}

describe('webhookAddress', () => {
  it.each([
    [undefined, undefined],
    ['8080', { host: '127.0.0.1', port: 8080 }],
    ['0.0.0.0:9000', { host: '0.0.0.0', port: 9000 }],
  ])('reads %s', (value, address) => {
    expect(webhookAddress(value)).toEqual(address);
  });

  it.each(['', 'x', '70000', 'host:'])('refuses %s', (value) => {
    expect(() => webhookAddress(value)).toThrow('--webhook must be a port or host:port');
  });
});

describe('readyIntakes', () => {
  it('keeps the forges whose webhook secret is configured', async () => {
    const intakes = await readyIntakes([forge('a', 's'), forge('b', undefined)], sources);
    expect(intakes.map(({ forge: id, secret }) => [id, secret])).toEqual([['a', 's']]);
  });

  it('refuses when no forge has a secret', async () => {
    await expect(readyIntakes([forge('b', undefined)], sources)).rejects.toThrow(
      '--webhook needs a webhook secret',
    );
  });
});
