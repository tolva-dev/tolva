import { describe, expect, it } from 'vitest';
import { pageLinks, siteHref } from './links.ts';

const root = '/site/docs';
const from = '/site/docs/guides/land.md';

describe('siteHref', () => {
  it.each([
    ['../reference/cli.md', '/tolva', '/tolva/reference/cli/'],
    ['../reference/cli.md#repoinit', '/tolva', '/tolva/reference/cli/#repoinit'],
    ['notifications.md', '/tolva', '/tolva/guides/notifications/'],
    ['index.md', '/tolva', '/tolva/guides/'],
    ['../index.md', '/tolva/', '/tolva/'],
    ['../concepts/stages.mdx', '/', '/concepts/stages/'],
  ])('%s under %s is %s', (url, base, expected) => {
    expect(siteHref(url, from, root, base)).toBe(expected);
  });

  it.each([
    'https://github.com/tolva-dev/tolva/blob/main/README.md',
    '#verdicts',
    '/tolva/reference/cli/',
    '../../../../docs/support.md',
    '../reference/cli/',
  ])('leaves %s alone', (url) => {
    expect(siteHref(url, from, root, '/tolva')).toBeUndefined();
  });
});

describe('pageLinks', () => {
  it('rewrites links and definitions anywhere in the tree', () => {
    const link = { type: 'link', url: 'notifications.md#channels', children: [] };
    const definition = { type: 'definition', url: '../reference/cli.md' };
    const external = { type: 'link', url: 'https://example.com/a.md' };
    const tree = {
      type: 'root',
      children: [{ type: 'paragraph', children: [link, external] }, definition],
    };
    pageLinks('/tolva', root)()(tree, { path: from });
    expect(link.url).toBe('/tolva/guides/notifications/#channels');
    expect(definition.url).toBe('/tolva/reference/cli/');
    expect(external.url).toBe('https://example.com/a.md');
  });
});
