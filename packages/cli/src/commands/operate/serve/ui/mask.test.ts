import { describe, expect, it } from 'vitest';
import { masked, maskText } from './mask.ts';

describe('masked', () => {
  it.each([
    {
      name: 'a token',
      value: { serve: { token: 'a'.repeat(40) } },
      shown: { serve: { token: maskText } },
    },
    { name: 'a token path', value: { tokenPath: '/run/t' }, shown: { tokenPath: '/run/t' } },
    { name: 'a webhook secret', value: { webhookSecret: 's' }, shown: { webhookSecret: maskText } },
    { name: 'env names', value: { env: ['GH_TOKEN'] }, shown: { env: ['GH_TOKEN'] } },
    {
      name: 'a plain origin',
      value: { url: 'https://gitlab.example.com' },
      shown: { url: 'https://gitlab.example.com' },
    },
    {
      name: 'a URL with a path',
      value: { url: 'https://hooks.example.com/T0/B0/xyz' },
      shown: { url: `https://hooks.example.com/${maskText}` },
    },
    {
      name: 'credentials in a URL',
      value: { url: 'https://user:pw@example.com' },
      shown: { url: `https://example.com/${maskText}` },
    },
    {
      name: "a channel's own settings",
      value: { channels: [{ notifier: 'slack', name: 'ops', channel: '#x' }] },
      shown: { channels: [{ notifier: 'slack', name: 'ops', channel: maskText }] },
    },
    { name: 'numbers and lists', value: { a: 1, b: [true, 'x'] }, shown: { a: 1, b: [true, 'x'] } },
    {
      name: 'a secret object',
      value: { ci: { circleci: { token: { nested: 'x' } } } },
      shown: { ci: { circleci: { token: maskText } } },
    },
  ])('$name', ({ value, shown }) => {
    expect(masked(value)).toEqual(shown);
  });
});
