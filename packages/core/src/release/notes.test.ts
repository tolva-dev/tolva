import { describe, expect, it } from 'vitest';
import { changelogSection, releaseEntry, releaseNotes, withChangelog } from './notes.ts';

const url = (n: number) => `https://f/o/r/pull/${n}`;
const entries = [
  releaseEntry({ number: 1, title: 'feat: add export', url: url(1) }, false),
  releaseEntry({ number: 2, title: 'fix: quote <!-- x --> commas', url: url(2) }, false),
  releaseEntry({ number: 3, title: 'chore: tidy', url: url(3) }, true),
];

describe('releaseEntry', () => {
  it('sorts by the conventional title and a breaking verdict, and cleans the title', () => {
    expect(entries.map((entry) => [entry.section, entry.title])).toEqual([
      ['Features', 'feat: add export'],
      ['Fixes', 'fix: quote commas'],
      ['Breaking changes', 'chore: tidy'],
    ]);
  });
});

describe('releaseNotes', () => {
  it('links every line to its pull request and drops prose for others', () => {
    const prose = {
      summary: 'Exports arrive.',
      lines: [
        { pull: 1, text: 'Export to CSV' },
        { pull: 9, text: 'Invented' },
      ],
    };
    expect(releaseNotes(entries, prose)).toBe(
      [
        'Exports arrive.',
        '',
        '### Breaking changes',
        '',
        `- chore: tidy ([#3](${url(3)}))`,
        '',
        '### Features',
        '',
        `- Export to CSV ([#1](${url(1)}))`,
        '',
        '### Fixes',
        '',
        `- fix: quote commas ([#2](${url(2)}))`,
      ].join('\n'),
    );
  });
});

describe('withChangelog', () => {
  it('starts a changelog', () => {
    expect(withChangelog(undefined, '1.0.0 (2026-12-03)', 'notes')).toBe(
      '# Changelog\n\n## 1.0.0 (2026-12-03)\n\nnotes\n',
    );
  });

  it('puts the release after the title', () => {
    const existing = '# Changelog\n\n## 0.9.0\n\nold\n';
    expect(withChangelog(existing, '1.0.0', 'new')).toBe(
      '# Changelog\n\n## 1.0.0\n\nnew\n\n## 0.9.0\n\nold\n',
    );
  });
});

describe('changelogSection', () => {
  const text = '# Changelog\n\n## 1.10.0 (2026-12-03)\n\nten\n\n## 1.1.0\n\none\n';
  it.each([
    ['1.10.0', 'ten'],
    ['1.1.0', 'one'],
    ['1.1', undefined],
  ])('reads the notes of %s', (version, notes) => {
    expect(changelogSection(text, version)).toBe(notes);
  });
});
