import { describe, expect, it } from 'vitest';
import { prepend, section } from './changelog.ts';
import { nextVersion } from './next-version.ts';

const url = 'https://github.com/tolva-dev/tolva';
const commit = (subject: string, hash = 'a'.repeat(40)) => ({ hash, subject });

describe('nextVersion', () => {
  it('bumps patch, minor, and major', () => {
    expect(
      ['patch', 'minor', 'major'].map((bump) => nextVersion('0.1.4', bump as 'patch')),
    ).toEqual(['0.1.5', '0.2.0', '1.0.0']);
  });
});

describe('changelog', () => {
  it('groups commits by Conventional Commits type and links them', () => {
    const text = section(
      '0.2.0',
      '2026-12-01',
      [
        commit('feat(cli): add x'),
        commit('fix: y'),
        commit('refactor!: drop z'),
        commit('docs: w'),
        commit('chore(release): v0.1.0'),
      ],
      url,
    );
    expect(text).toBe(
      [
        '## [0.2.0] - 2026-12-01',
        '',
        '### 💥 Breaking changes',
        '',
        `- refactor!: drop z ([aaaaaaa](${url}/commit/${'a'.repeat(40)}))`,
        '',
        '### ✨ Features',
        '',
        `- feat(cli): add x ([aaaaaaa](${url}/commit/${'a'.repeat(40)}))`,
        '',
        '### 🐛 Bug fixes',
        '',
        `- fix: y ([aaaaaaa](${url}/commit/${'a'.repeat(40)}))`,
        '',
        '### 📝 Other changes',
        '',
        `- docs: w ([aaaaaaa](${url}/commit/${'a'.repeat(40)}))`,
        '',
      ].join('\n'),
    );
    expect(section('0.2.1', '2026-12-02', [], url)).toContain('- No notable changes');
  });

  it('puts the new release first and keeps earlier ones', () => {
    const first = prepend(undefined, section('0.1.0', '2026-11-30', [commit('feat: a')], url));
    expect(first.startsWith('# Changelog\n')).toBe(true);
    const second = prepend(first, section('0.2.0', '2026-12-01', [commit('fix: b')], url));
    expect(second.indexOf('## [0.2.0]')).toBeLessThan(second.indexOf('## [0.1.0]'));
    expect(second.match(/# Changelog/g)).toHaveLength(1);
  });
});
