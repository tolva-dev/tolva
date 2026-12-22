import { describe, expect, it } from 'vitest';
import { href, html, outsideUrl, raw, time } from './html.ts';
import { badge, table } from './parts.ts';
import { repoOf } from './view.ts';
import { squashed } from './pull.fixtures.ts';

describe('html', () => {
  it('escapes every value but markup it was handed', () => {
    const value = '<img src=x onerror=alert(1)>';
    expect(html`<p title="${value}">${value}${raw('<b>ok</b>')}</p>`.html).toBe(
      '<p title="&lt;img src=x onerror=alert(1)&gt;">&lt;img src=x onerror=alert(1)&gt;<b>ok</b></p>',
    );
  });

  it('joins lists and leaves out nothing values', () => {
    expect(html`${['a', html`<i>b</i>`, null, undefined, false, 0]}`.html).toBe('a<i>b</i>0');
  });
});

describe('href', () => {
  it.each([
    ['/', {}, '/'],
    ['/pull', { repo: 'o/r', number: 3 }, '/pull?repo=o%2Fr&number=3'],
    ['/log', { kind: '', repo: undefined, limit: 5 }, '/log?limit=5'],
  ])('%s %j', (path, params, expected) => expect(href(path, params)).toBe(expected));
});

describe('outsideUrl', () => {
  it.each([
    ['https://github.com/o/r/pull/1', 'https://github.com/o/r/pull/1'],
    ['http://x.test/', 'http://x.test/'],
    ['javascript:alert(1)', undefined],
    ['data:text/html,<b>', undefined],
    ['not a url', undefined],
    [undefined, undefined],
  ])('%s', (url, expected) => expect(outsideUrl(url)).toBe(expected));
});

describe('parts', () => {
  it('captions a table for screen readers and says when it is empty', () => {
    const shown = squashed(
      table({ caption: 'Runs', head: ['A'], rows: [['<x>']], none: 'none' }).html,
    );
    expect(shown).toContain('<caption class="sr-only">Runs</caption>');
    expect(shown).toContain('<th scope="col">A</th>');
    expect(shown).toContain('<td>&lt;x&gt;</td>');
    expect(table({ caption: 'Runs', head: ['A'], rows: [], none: 'No runs.' }).html).toBe(
      '<p class="empty">No runs.</p>',
    );
  });

  it.each([
    ['pass', 'good'],
    ['breach', 'bad'],
    ['near', 'warn'],
    ['constructor', 'quiet'],
    [null, 'quiet'],
  ])('badge %s says its word with tone %s', (word, tone) => {
    expect(badge(word).html).toBe(`<span class="badge ${tone}">${word ?? 'unknown'}</span>`);
  });

  it('marks a time with its machine-readable value', () => {
    expect(time('2026-12-01T10:00:00.000Z').html).toBe(
      '<time datetime="2026-12-01T10:00:00.000Z">2026-12-01 10:00:00</time>',
    );
  });
});

describe('repoOf', () => {
  it.each([
    ['repo=o/r', 'o/r'],
    ['repo=%20o/r%20', 'o/r'],
    ['repo=o', undefined],
    ['repo=../..', undefined],
    ['repo=group/sub/name', 'group/sub/name'],
    ['repo=o/../x', undefined],
    ['repo=o//x', undefined],
    ['', undefined],
  ])('%s', (query, expected) => expect(repoOf(new URLSearchParams(query))).toBe(expected));
});
