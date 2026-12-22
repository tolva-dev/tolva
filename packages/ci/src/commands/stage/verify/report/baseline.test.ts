import { describe, expect, it } from 'vitest';
import type { Baseline } from '../base-bundle.ts';
import { verifyReport } from './index.ts';
import { baselineNote } from './baseline.ts';
import { sampleInput } from './report.fixtures.ts';

const none = (reason: 'no-bundle-option' | 'not-recorded' | 'timed-out', waited = 0): Baseline => ({
  source: 'none',
  reason,
  waited,
});

describe('baselineNote', () => {
  it.each<[Baseline, string]>([
    [{ source: 'bundle', waited: 0 }, 'come from the `tolva-measure` bundle its CI recorded.'],
    [
      { source: 'bundle', waited: 190 },
      'come from the `tolva-measure` bundle its CI recorded, after waiting 3 min for its run to finish.',
    ],
    [
      none('no-bundle-option'),
      "are unmeasured: without `--bundle`, the base's CI artifacts are not read.",
    ],
    [none('not-recorded', 30), 'are unmeasured: its CI recorded no `tolva-measure` bundle.'],
    [
      none('timed-out', 900),
      'are unmeasured: its CI run did not finish within 15 min; re-run Verify once it has.',
    ],
  ])('names the source of %o', (baseline, text) => {
    expect(baselineNote(baseline)).toEqual([
      '',
      `The base's tests, coverage, SARIF, and SBOM indicators ${text}`,
    ]);
  });

  it('says nothing when the source is unknown', () => {
    expect(baselineNote(undefined)).toEqual([]);
  });

  it('sits in the indicator section of the report', () => {
    const report = verifyReport({ ...sampleInput(), baseline: { source: 'bundle', waited: 0 } });
    const section = report.slice(
      report.indexOf('Indicators'),
      report.indexOf('</details>', report.indexOf('Indicators')),
    );
    expect(section).toContain('bundle its CI recorded.');
  });
});
