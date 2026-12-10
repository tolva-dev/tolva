import { describe, expect, it } from 'vitest';
import { fakeSite } from '@tolva/runtime/forge/forge.fixtures.ts';
import {
  commitLink,
  fileLink,
  noLinks,
  onForge,
  subjectLink,
  type ForgeTarget,
} from './forge-links.ts';
import { squashed } from './pull.fixtures.ts';

const links = new Map([['o/r', fakeSite]]);

describe('onForge', () => {
  it.each<[string, ForgeTarget, string]>([
    ['a pull request', { kind: 'pull', number: 12 }, 'https://github.com/o/r/pull/12'],
    ['an issue', { kind: 'issue', number: 9 }, 'https://github.com/o/r/issues/9'],
    ['a commit', { kind: 'commit', sha: 'abc' }, 'https://github.com/o/r/commit/abc'],
    [
      'a file at a line',
      { kind: 'blob', ref: 'h1', path: 'src/a b.ts', line: 3 },
      'https://github.com/o/r/blob/h1/src/a%20b.ts#L3',
    ],
  ])('links %s in a new tab', (_, target, url) => {
    const out = squashed(onForge(links, 'o/r', target, 'label').html);
    expect(out).toContain(`href="${url}" target="_blank" rel="noopener noreferrer"`);
    expect(out).toContain('<span class="sr-only">label on GitHub</span>');
  });

  it.each<[string, string, ForgeTarget]>([
    ['a repository without a site', 'x/y', { kind: 'pull', number: 1 }],
    ['a forge without the template', 'o/r', { kind: 'run', id: 5 }],
  ])('leaves out %s', (_, repo, target) => {
    expect(onForge(links, repo, target, 'label').html).toBe('');
  });
});

describe('the in-app links', () => {
  it('keeps the pull request page first and adds the forge after it', () => {
    const out = subjectLink(links, 'o/r', { kind: 'pull', number: 7 }, '#7').html;
    expect(out.indexOf('href="/pull?repo=o%2Fr&amp;number=7"')).toBeLessThan(
      out.indexOf('https://github.com/o/r/pull/7'),
    );
  });

  it('shows an issue as text with its forge link, and anything else as text', () => {
    expect(squashed(subjectLink(links, 'o/r', { kind: 'issue', number: 3 }, '#3').html)).toMatch(
      /^#3<a class="forge" href="https:\/\/github.com\/o\/r\/issues\/3"/,
    );
    expect(subjectLink(links, 'o/r', { kind: 'repository' }, 'repository').html).toBe('repository');
  });

  it('shows commits and files as code, linked only where the forge is known', () => {
    expect(squashed(commitLink(noLinks, 'o/r', 'abcdef1234567890').html)).toBe(
      '<code>abcdef123456</code>',
    );
    expect(fileLink(links, 'o/r', { ref: undefined, path: 'a.ts', line: 2 }).html).toBe(
      '<code>a.ts:2</code>',
    );
  });
});
