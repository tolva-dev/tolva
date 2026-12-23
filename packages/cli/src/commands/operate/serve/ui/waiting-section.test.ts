import { describe, expect, it } from 'vitest';
import { fakeSite } from '@tolva/runtime/forge/forge.fixtures.ts';
import type { WaitingPull } from '../../waiting/waiting.ts';
import { squashed } from './pull.fixtures.ts';
import { waitingSection } from './waiting-section.ts';

const pull = (number: number, reason: WaitingPull['reason'], action: string): WaitingPull => ({
  ...{ repo: 'o/r', number, reason, action, head: 'h', since: '2026-12-22T00:00:00.000Z' },
  detail: `<b>${reason}</b>`,
});
const links = new Map([['o/r', fakeSite]]);

describe('the waiting for you list', () => {
  const waiting = [pull(546, 'manual', 'review and merge it'), pull(7, 'decision', 'answer it')];
  const page = squashed(waitingSection({ ok: true, result: waiting }, undefined, links).html);

  it('groups the pull requests by why, decisions first, with their forge links', () => {
    expect(page.indexOf('A Verify decision (1)')).toBeLessThan(
      page.indexOf('No land rule lets tolva merge it (1)'),
    );
    expect(page).toContain('href="https://github.com/o/r/pull/546"');
    expect(page).toContain('href="/pull?repo=o%2Fr&amp;number=546"');
    expect(page).toContain('review and merge it');
    expect(page).toContain('<a href="/decisions?repo=o%2Fr">answer it</a>');
    expect(page).toContain('&lt;b&gt;manual&lt;/b&gt;');
  });

  it('names the repository only when the page shows every repository', () => {
    const one = squashed(waitingSection({ ok: true, result: waiting }, 'o/r').html);
    expect(page).toContain('<th scope="col">Repository</th>');
    expect(one).not.toContain('<th scope="col">Repository</th>');
  });

  it('says when nothing waits or the run log could not be read', () => {
    expect(waitingSection({ ok: true, result: [] }, 'o/r').html).toContain(
      'No pull request is waiting for you.',
    );
    const failed = { ok: false as const, error: 'gone', missing: false };
    expect(waitingSection(failed, 'o/r').html).toContain('Could not read the run log: gone');
  });
});
