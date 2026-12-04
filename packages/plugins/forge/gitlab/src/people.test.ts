import { describe, expect, it } from 'vitest';
import { api, head, recordedFetch, repo, type Recorded } from './api.fixtures.ts';
import { gitlabForge } from './gitlab.ts';

const instance = 'https://gitlab.com/api/v4';
const forgeWith = (responses: Record<string, Recorded>) =>
  gitlabForge({ repo, token: 't', fetch: recordedFetch(responses) });

describe('canWrite', () => {
  it.each<[string, Record<string, Recorded>, boolean]>([
    ['a maintainer', { [`GET ${api}/members/all/5`]: { body: { access_level: 40 } } }, true],
    ['a member without a level', { [`GET ${api}/members/all/5`]: { body: {} } }, false],
    ['someone the members API fails for', { [`GET ${api}/members/all/5`]: { status: 500 } }, false],
  ])('answers %s with %s', async (_, members, expected) => {
    const users = { [`GET ${instance}/users?username=alice`]: { body: [{ id: 5 }] } };
    expect(await forgeWith({ ...users, ...members }).canWrite('alice')).toBe(expected);
  });

  it('is false when the user lookup fails', async () => {
    const failing = { [`GET ${instance}/users?username=alice`]: { status: 500 } };
    expect(await forgeWith(failing).canWrite('alice')).toBe(false);
  });
});

describe('commitDate', () => {
  it.each<[string, Recorded, string | undefined]>([
    [
      'the committer date',
      { body: { committed_date: '2026-12-01T10:00:00Z' } },
      '2026-12-01T10:00:00Z',
    ],
    ['undefined for a commit without one', { body: {} }, undefined],
    ['undefined when the commit cannot be read', { status: 404 }, undefined],
  ])('reads %s', async (_, answer, expected) => {
    const forge = forgeWith({ [`GET ${api}/repository/commits/${head}`]: answer });
    expect(await forge.commitDate?.(head)).toBe(expected);
  });
});
