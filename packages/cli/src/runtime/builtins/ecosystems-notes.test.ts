import { markersOf } from '@tolva/plugin-checks-notes';
import { describe, expect, it } from 'vitest';
import { builtins } from './index.ts';

const cLike = { inline: ['//', '/*'], leading: ['*'] };
const hash = { inline: ['#'], leading: [] };
const only = (marker: string) => ({ inline: [marker], leading: [] });

/** Every file the notes module read comments of before the markers moved into the ecosystems. */
const expected: [string[], { inline: string[]; leading: string[] }][] = [
  [
    'ts tsx mts cts js jsx mjs cjs java kt kts scala groovy gradle go rs c h cc cpp hpp cs swift dart zig proto css scss less'.split(
      ' ',
    ),
    cLike,
  ],
  [['php'], { inline: ['//', '/*', '#'], leading: ['*'] }],
  ['py rb sh bash zsh fish pl pm r ex exs cr nim tf hcl yml yaml toml cmake'.split(' '), hash],
  [['sql', 'lua', 'hs', 'elm'], only('--')],
  [['clj', 'cljs', 'el', 'lisp', 'scm'], only(';')],
  [['erl', 'tex'], only('%')],
  [['vue', 'svelte'], { inline: ['<!--', '//', '/*'], leading: ['*'] }],
  [['html', 'xml'], only('<!--')],
];
const names = ['Dockerfile', 'Makefile', 'Rakefile', 'Gemfile'];

describe('comment markers over the built-in ecosystems', () => {
  const known = markersOf(builtins.ecosystems);

  it.each(expected.flatMap(([extensions, markers]) => extensions.map((e) => [e, markers])))(
    '.%s',
    (extension, markers) => {
      expect(known(`src/a.${String(extension)}`)).toEqual(markers);
    },
  );

  it.each(names)('%s', (name) => {
    expect(known(`svc/${name}`)).toEqual(hash);
  });

  it('knows no other format', () => {
    expect(['a.md', 'a.json', 'README', 'a.txt'].map(known)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
