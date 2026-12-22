import { describe, expect, it } from 'vitest';
import type { OwnerConfig } from '../config/config.ts';
import { forgeSettings, legacyForgeSections } from './settings.ts';

const app = { app: { id: 1, privateKeyPath: '/k.pem' } };
const other = { app: { id: 2, privateKeyPath: '/other.pem' } };

describe('forgeSettings', () => {
  it.each<[string, OwnerConfig | undefined, string, unknown]>([
    ['no owner config', undefined, 'github', undefined],
    ['the forges section', { forges: { github: app } }, 'github', app],
    ['the deprecated section', { github: app }, 'github', app],
    [
      'the forges section over the deprecated one',
      { forges: { github: app }, github: other },
      'github',
      app,
    ],
    ['another forge by its id', { forges: { forgejo: app } }, 'forgejo', app],
    ['no other top-level section', { tools: { fetch: true } }, 'tools', undefined],
  ])('reads %s', (_, owner, id, expected) => {
    expect(forgeSettings(owner, id)).toEqual(expected);
  });
});

describe('legacyForgeSections', () => {
  it('names the deprecated sections still set', () => {
    expect(legacyForgeSections({ github: app, forges: { github: app } })).toEqual(['github']);
    expect(legacyForgeSections({ forges: { github: app } })).toEqual([]);
  });
});
