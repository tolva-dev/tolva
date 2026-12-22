import { describe, expect, it } from 'vitest';
import { hostile, squashed } from './pull.fixtures.ts';
import type { RepoEntry } from './repo-catalog.ts';
import { ago, repoPicker } from './repo-picker.ts';

const now = new Date('2026-12-06T12:00:00.000Z');

const entry = (repo: string, owner: string, name: string): RepoEntry => ({
  ...{ repo, owner, name, open: 2, decisions: 1, lastVerdict: undefined },
  lastRun: { command: hostile, code: 0, at: '2026-12-06T09:00:00.000Z' },
});

describe('the repository selector', () => {
  const page = squashed(
    repoPicker({
      repo: 'o/r',
      repos: [entry('o/r', 'o', 'r'), entry('g/sub/p', 'g/sub', 'p')],
      action: '/indicators',
      now,
    }).html,
  );

  it('lists each owner with its repositories, the chosen one marked', () => {
    expect(page.indexOf('<span>g/sub</span>')).toBeLessThan(page.indexOf('<span>o</span>'));
    expect(page).toMatch(/href="\/indicators\?repo=o%2Fr" data-repo="o\/r"\s*aria-current="true"/);
    expect(page).toContain('<span class="picker-current">o/r</span>');
    expect(page).toContain('href="/indicators" data-repo=""');
  });

  it('shows open work, waiting decisions, and the last run as text', () => {
    expect(page).toContain('2 open');
    expect(page).toContain('1 decision<');
    expect(page).toContain('<span class="badge good">ok</span>');
    expect(page).toContain('3h ago');
    expect(page).not.toContain('<script>');
  });

  it.each([
    ['2026-12-06T11:59:30.000Z', 'just now'],
    ['2026-12-06T11:15:00.000Z', '45m ago'],
    ['2026-12-03T12:00:00.000Z', '3d ago'],
  ])('says %s was %s', (at, text) => {
    expect(ago(at, now).html).toContain(`>${text}</time>`);
  });
});
