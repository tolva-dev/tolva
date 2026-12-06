import { describe, expect, it } from 'vitest';
import { fakeSite } from '@tolva/runtime/forge/forge.fixtures.ts';
import { findingsOn, latestHead, runtimeOn, verdictsOn } from './pull-model.ts';
import { recordingHref, runtimeSection } from './pull-evidence.ts';
import { pullSections } from './view-pull.ts';
import { pullEvent, pullEvents, squashed } from './pull.fixtures.ts';
import type { EventOf } from './pull-model.ts';

describe('the pull request page', () => {
  const links = new Map([['o/r', fakeSite]]);
  const page = squashed(pullSections(pullEvents).html);

  it('reads the newest verdict and only the findings recorded with it', () => {
    expect(latestHead(pullEvents)).toBe('h1');
    expect(verdictsOn(pullEvents, 'h1').map((event) => event.payload.verdict)).toEqual(['fail']);
    expect(findingsOn(pullEvents, 'h1')).toHaveLength(2);
    expect(page).not.toContain('stale head');
  });

  it('groups findings by effect, blocking first', () => {
    expect(page.indexOf('Blocking (1)')).toBeLessThan(page.indexOf('For information (1)'));
    expect(page).not.toContain('Needs your decision');
    expect(page).toContain('<code>a.ts:3</code>');
  });

  it('shows forge and run text as text and drops links that are not http', () => {
    expect(page).not.toContain('<script>');
    expect(page).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&amp;');
    expect(page).not.toContain('javascript:');
  });

  it('tables the trade-off, the recipe steps, and the runtime results with recordings', () => {
    expect(page).toContain('<code>coverage/line</code>');
    expect(page).toContain(
      '<td class="num">80 %</td><td class="num">78 %</td><td class="num">-2</td><td class="num">-0.25</td>',
    );
    expect(page).toContain('<code>reproduce</code>');
    expect(runtimeOn(pullEvents, 'h1')).toHaveLength(1);
    expect(page).toContain('href="/recordings/o/r/pull-7/h1/claim-cancel-ab/head"');
  });

  it('links the head and the evidence files into the head on the forge', () => {
    const linked = squashed(pullSections(pullEvents, [], { repo: 'o/r', links }).html);
    expect(linked).toContain('href="https://github.com/o/r/commit/h1"');
    expect(linked).toContain('href="https://github.com/o/r/blob/h1/a.ts#L3"');
    expect(page).not.toContain('target="_blank" rel="noopener noreferrer" title');
  });

  it('says what is missing on a pull request nothing was recorded for', () => {
    const empty = pullSections([]).html;
    expect(empty).toContain('No verdict recorded for this pull request.');
    expect(empty).toContain('No trade-off recorded for this pull request.');
  });
});

describe('recordingHref', () => {
  it.each([
    ['o/r/pull-1/h/x/head', '/recordings/o/r/pull-1/h/x/head'],
    ['a b/c#d', '/recordings/a%20b/c%23d'],
  ])('%s', (path, expected) => expect(recordingHref(path)).toBe(expected));
});

describe('runtimeSection', () => {
  type Runtime = EventOf<'smoke/result' | 'differential/result'>;
  const results = [
    pullEvent('smoke/result', { name: 'boots', side: 'head', result: 'pass' }),
    pullEvent('differential/result', { name: 'help', input: '--help', result: 'same' }),
    pullEvent('differential/result', { name: 'version', result: 'changed', reason: 'differs' }),
  ] as Runtime[];
  const shown = squashed(runtimeSection(results).html);

  it.each([
    ['a smoke check by name and side', '<td>smoke</td><td>boots</td><td>head</td>'],
    ['a differential check with its input', '<td>help<code>--help</code></td><td>base → head</td>'],
    ['a differential check without input', '<td>version</td><td>base → head</td>'],
  ])('shows %s', (_, expected) => expect(shown).toContain(expected));
});
