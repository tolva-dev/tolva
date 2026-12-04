import { describe, expect, it } from 'vitest';
import { baseUrlOf, knownHosts, parseRemote } from './remote.ts';

describe('parseRemote', () => {
  const hosts = knownHosts({ GITLAB_HOST: 'https://code.example.com' });

  it.each([
    ['git@gitlab.com:group/proj.git', 'group', 'proj', 'https://gitlab.com'],
    ['ssh://git@gitlab.com:2222/group/sub/proj.git', 'group/sub', 'proj', 'https://gitlab.com'],
    ['https://gitlab.com/group/sub/proj.git', 'group/sub', 'proj', 'https://gitlab.com'],
    ['https://oauth2:abc@gitlab.com/group/proj/', 'group', 'proj', 'https://gitlab.com'],
    ['git@gitlab.example.com:team/app.git', 'team', 'app', 'https://gitlab.example.com'],
    ['http://gitlab.internal:8080/team/app', 'team', 'app', 'http://gitlab.internal:8080'],
    ['git@code.example.com:team/app.git', 'team', 'app', 'https://code.example.com'],
  ])('parses %s', (url, owner, name, baseUrl) => {
    expect(parseRemote(url, hosts)).toEqual({ owner, name, baseUrl });
  });

  it.each([
    'git@github.com:o/r.git',
    'https://bitbucket.org/o/r.git',
    'https://gitlab.com/only-group',
    'https://code.other.com/o/r.git',
  ])('ignores %s', (url) => {
    expect(parseRemote(url, hosts)).toBeUndefined();
  });

  it('defaults to gitlab.com for a repository it did not parse', () => {
    expect(baseUrlOf({ owner: 'o', name: 'r' })).toBe('https://gitlab.com');
  });

  it('reads comma-separated hosts, with or without a scheme', () => {
    expect(knownHosts({ GITLAB_HOST: 'a.example.com, https://b.example.com/' })).toEqual([
      'gitlab.com',
      'a.example.com',
      'b.example.com',
    ]);
  });
});
