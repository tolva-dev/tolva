import { describe, expect, it } from 'vitest';
import { parseRemote } from './remote.ts';

describe('parseRemote', () => {
  it.each([
    'git@bitbucket.org:team/app.git',
    'ssh://git@bitbucket.org/team/app.git',
    'https://bitbucket.org/team/app.git',
    'https://alice@bitbucket.org/team/app',
    'https://x-token-auth:abc@bitbucket.org/team/app/',
    'git@BitBucket.org:team/app',
  ])('parses %s', (url) => {
    expect(parseRemote(url)).toEqual({ owner: 'team', name: 'app' });
  });

  it.each([
    'git@github.com:team/app.git',
    'https://gitlab.com/team/app.git',
    'https://bitbucket.example.com/scm/team/app.git',
    'https://bitbucket.org/team',
    'https://bitbucket.org/team/sub/app.git',
  ])('ignores %s', (url) => {
    expect(parseRemote(url)).toBeUndefined();
  });
});
