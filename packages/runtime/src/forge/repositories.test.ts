import type { ForgeProvider } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { builtins } from '../builtins/index.ts';
import { repositorySlug, repositorySource } from './repositories.ts';

function provider(id: string, host: string, cloneUrl?: (slug: string) => string): ForgeProvider {
  return {
    id,
    matches: (remote) => (remote.includes(host) ? { owner: 'o', name: 'r' } : undefined),
    open: () => {
      throw new Error('not opened');
    },
    ...(cloneUrl && { cloneUrl }),
  };
}

const forges = [
  provider('gitlab', 'gitlab.example.com'),
  provider('github', 'github.com', (slug) => `https://github.com/${slug}.git`),
];

describe('repositorySlug', () => {
  it.each([
    ['o/r', 'o/r'],
    ['https://gitlab.com/g/sub/p.git', 'g/sub/p'],
    ['https://gitlab.example.com:8443/g/p/', 'g/p'],
    ['git@gitlab.com:g/sub/p.git', 'g/sub/p'],
    ['ssh://git@gitlab.example.com:2222/g/p.git', 'g/p'],
  ])('%s is keyed as %s', (entry, slug) => {
    expect(repositorySlug(entry)).toBe(slug);
  });
});

describe('repositorySource', () => {
  it('clones an owner/name from the first forge that clones by slug', () => {
    expect(repositorySource('o/r', forges)).toEqual({
      slug: 'o/r',
      url: 'https://github.com/o/r.git',
    });
  });

  it('clones a remote URL as written when a forge recognizes it', () => {
    const url = 'git@gitlab.example.com:g/sub/p.git';
    expect(repositorySource(url, forges)).toEqual({ slug: 'g/sub/p', url });
  });

  it('refuses a URL no forge recognizes, one carrying a password, and a slug no forge clones', () => {
    expect(() => repositorySource('https://example.org/g/p.git', forges)).toThrow(
      /matches no registered forge/,
    );
    expect(() => repositorySource('https://me:t0k@gitlab.example.com/g/p.git', forges)).toThrow(
      /keep credentials out/,
    );
    expect(() => repositorySource('o/r', forges.slice(0, 1))).toThrow(/can clone o\/r/);
  });

  it.each([
    ['git@bitbucket.org:team/app.git', 'team/app'],
    ['https://alice@bitbucket.org/team/app.git', 'team/app'],
  ])('clones the Bitbucket remote %s as written, keyed as %s', (url, slug) => {
    expect(repositorySource(url, builtins.forges)).toEqual({ slug, url });
  });
});
