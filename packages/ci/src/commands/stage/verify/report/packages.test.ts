import type { DiffPackageReport } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { verifyReport } from './index.ts';
import { packageSection } from './packages.ts';
import { indicator, sampleInput, signal } from './report.fixtures.ts';

function pkg(name: string, scope: DiffPackageReport['scope'], moves: [number, number][]) {
  const indicators = moves.map(([base, value], index) =>
    indicator(
      `demo/rule-${index}`,
      base,
      value,
      value > base ? [signal('demo', `${name}/a.ts`, 1)] : [],
    ),
  );
  const aspects = [{ id: 'maintainability' as const, weight: 'normal' as const, indicators }];
  return { name, path: name, dependsOn: [], aspects, resolved: [], ...(scope && { scope }) };
}

const withPackages = (packages?: DiffPackageReport[]) => {
  const input = sampleInput();
  return { ...input, quality: { ...input.quality, ...(packages && { packages }) } };
};

describe('packageSection', () => {
  it('lists the touched and dependent packages with their moves, new signals, and breaches', () => {
    const section = packageSection(
      withPackages([
        pkg('core', 'touched', [
          [0, 5],
          [1, 2],
          [2, 3],
          [4, 3],
          [0, 0],
        ]),
        pkg('cli', 'dependent', [[0, 0]]),
      ]),
    );
    expect(section).toMatchObject({
      status: 'info',
      title: 'Packages',
      result: '1 package touched, 1 dependent, 1 breach',
    });
    expect(section?.body).toEqual([
      '| Package | Reached | Moved | New signals | Breaches |',
      '| --- | --- | --- | --- | --- |',
      '| `core` | touched | `demo/rule-0` 0 → 5, `demo/rule-1` 1 → 2, `demo/rule-2` 2 → 3, +1 more | 3 | ❌ `demo/rule-0` |',
      '| `cli` | dependent | none | 0 | none |',
    ]);
  });

  it('is left out without packages, and the report shows it when there are', () => {
    expect(packageSection(withPackages())).toBeUndefined();
    expect(packageSection(withPackages([]))).toBeUndefined();
    expect(verifyReport(withPackages([pkg('core', undefined, [[0, 0]])]))).toContain(
      '<b>Packages</b> · 1 package touched, 0 dependent',
    );
  });
});
