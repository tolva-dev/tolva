import { describe, expect, it } from 'vitest';
import { markersOf, noteIn } from './comments.ts';
import { toyLanguages } from './comments.fixtures.ts';

const known = markersOf(toyLanguages);
const note = (path: string, line: string) =>
  noteIn(line, known(path) ?? { inline: [], leading: [] });

describe('noteIn', () => {
  it.each([
    ['a.ts', '// TODO: split this', { keyword: 'TODO', text: 'split this' }],
    ['a.ts', 'run(); // FIXME(alice) handle errors', { keyword: 'FIXME', text: 'handle errors' }],
    ['a.ts', '/* HACK: retry twice */', { keyword: 'HACK', text: 'retry twice' }],
    ['a.ts', '   * XXX keep in sync', { keyword: 'XXX', text: 'keep in sync' }],
    ['a.ts', '// see below. TODO: tidy', { keyword: 'TODO', text: 'tidy' }],
    ['a.ts', '// TODO', { keyword: 'TODO', text: '' }],
    ['a.py', 'x = 1  # TODO: drop', { keyword: 'TODO', text: 'drop' }],
    ['Dockerfile', '# FIXME pin the image', { keyword: 'FIXME', text: 'pin the image' }],
    ['q.sql', '-- TODO: index', { keyword: 'TODO', text: 'index' }],
    ['a.html', '<!-- TODO: alt text -->', { keyword: 'TODO', text: 'alt text' }],
    ['b.html', '<!-- FIXME: odd end --!>', { keyword: 'FIXME', text: 'odd end' }],
    ['c.css', '/* TODO: spacing */', { keyword: 'TODO', text: 'spacing' }],
    ['a.ts', 'const s = "// TODO: not a comment";', undefined],
    ['a.ts', "const s = '# TODO: x'; // ok", undefined],
    ['a.ts', '// handles the TODO list', undefined],
    ['a.ts', '// TODOs live in the tracker', undefined],
    ['a.ts', 'const TODO = 1;', undefined],
    ['a.py', '# keeps a TODO list', undefined],
    ['a.ts', '# TODO: hash is not a comment here', undefined],
    ['README', '# TODO: unknown format', undefined],
  ])('%s %s', (path, line, expected) => {
    expect(note(path, line)).toEqual(expected);
  });
});

describe('markersOf', () => {
  it.each([
    ['src/a.ts', true],
    ['lib/Makefile', true],
    ['notes.md', false],
    ['image.png', false],
  ])('%s', (path, expected) => {
    expect(known(path) !== undefined).toBe(expected);
  });

  it('lets the first ecosystem that names a file win over the language-neutral formats', () => {
    const yaml = { id: 'toy', commentMarkers: [{ inline: ['//'], extensions: ['yml'] }] };
    expect(markersOf([yaml, ...toyLanguages])('a.yml')).toEqual({ inline: ['//'], leading: [] });
    expect(markersOf([])('a.yml')).toEqual({ inline: ['#'], leading: [] });
    expect(markersOf([])('a.ts')).toBeUndefined();
  });
});
