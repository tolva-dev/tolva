import { describe, expect, it } from 'vitest';
import type { IndicatorSeries } from '../../indicators/series.ts';
import { byCategory, categoryOf } from './indicator-categories.ts';
import { categorizedCards } from './indicator-groups.ts';
import { squashed } from './pull.fixtures.ts';

describe('indicator categories', () => {
  it.each([
    ['coverage/lines', 'tests'],
    ['tests/flaky', 'tests'],
    ['complexity/cognitive-total', 'complexity'],
    ['metrics/maintainability-avg', 'complexity'],
    ['classes/wmc-max', 'complexity'],
    ['metrics/code-lines', 'size'],
    ['classes/count', 'size'],
    ['duplicates/ratio', 'duplication'],
    ['graph/cycles', 'architecture'],
    ['unused/export', 'architecture'],
    ['unused/dependency', 'dependencies'],
    ['deps/libyear', 'dependencies'],
    ['secrets/gitleaks', 'security'],
    ['workflows/zizmor', 'security'],
    ['workflows/actionlint', 'tooling'],
    ['docs/doc-coverage', 'docs'],
    ['api/exported-count', 'api'],
    ['types/escapes', 'api'],
    ['bench/regression', 'performance'],
    ['features/invalid-feature', 'features'],
    ['acme:custom/thing', 'other'],
  ])('puts %s under %s', (indicator, id) => {
    expect(categoryOf(indicator).id).toBe(id);
  });

  const series = (indicator: string, status: 'breach' | 'near' | null, worse = false) =>
    ({
      ...{ repo: 'o/r', indicator, direction: 'down', latest: 1, best: 0, drawdown: 1 },
      points: [{ at: '2026-12-01T00:00:00.000Z', commit: 'c', value: 1, status }],
      trend: worse ? { window: 5, slope: 1, heading: 'worse' } : null,
    }) as IndicatorSeries;
  const all = [
    series('tests/flaky', 'breach'),
    series('coverage/lines', 'near', true),
    series('docs/broken-link', null),
  ];

  it('counts breaches, near values, and worsening series per category, in page order', () => {
    const rows = byCategory(all).map(({ category, breaches, warnings, worse }) => [
      category.id,
      { breaches, warnings, worse },
    ]);
    expect(rows).toEqual([
      ['tests', { breaches: 1, warnings: 1, worse: 1 }],
      ['docs', { breaches: 0, warnings: 0, worse: 0 }],
    ]);
  });

  it('opens only the categories that need attention and links each from the index', () => {
    const page = squashed(categorizedCards(all).html);
    expect(page).toMatch(/<details class="category" id="category-tests"\s+open>/);
    expect(page).toContain('<details class="category" id="category-docs">');
    expect(page).toContain('href="#category-docs"');
    expect(page).toContain('<span class="badge bad">1 breach</span>');
    expect(page).toContain('<span class="badge quiet">0 breaches</span>');
  });
});
