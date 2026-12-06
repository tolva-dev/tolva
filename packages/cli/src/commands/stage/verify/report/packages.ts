import type { DiffIndicatorReport, DiffPackageReport } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { more, plural, table } from '../../../../runtime/report/markdown.ts';

const maxPackages = 20;
const maxMoves = 3;

/** The packages the change touches and those depending on them: what moved, broke, or is new in each. */
export function packageSection({ quality }: ReportInput): Section | undefined {
  const packages = quality.packages ?? [];
  if (packages.length === 0) return undefined;
  const touched = packages.filter((pkg) => pkg.scope !== 'dependent').length;
  const breaches = packages.flatMap((pkg) => indicatorsOf(pkg).filter(isNewBreach)).length;
  const reached = `${plural(touched, 'package')} touched, ${packages.length - touched} dependent`;
  return {
    status: breaches > 0 ? 'info' : 'pass',
    title: 'Packages',
    result: breaches > 0 ? `${reached}, ${plural(breaches, 'breach', 'breaches')}` : reached,
    body: [
      ...table(
        ['Package', 'Reached', 'Moved', 'New signals', 'Breaches'],
        packages.slice(0, maxPackages).map(row),
      ),
      ...more(packages.length - maxPackages, 'packages'),
    ],
  };
}

function row(pkg: DiffPackageReport): string[] {
  const indicators = indicatorsOf(pkg);
  const moved = indicators.filter((indicator) => indicator.base !== indicator.value);
  const fresh = indicators.flatMap((i) => i.signals).filter((s) => s.diff === 'new').length;
  const breaches = indicators.filter(isNewBreach).map((indicator) => `\`${indicator.id}\``);
  return [
    `\`${pkg.name}\``,
    pkg.scope ?? 'touched',
    movedText(moved),
    `${fresh}`,
    breaches.length > 0 ? `❌ ${breaches.join(', ')}` : 'none',
  ];
}

function movedText(moved: DiffIndicatorReport[]): string {
  if (moved.length === 0) return 'none';
  const shown = moved
    .slice(0, maxMoves)
    .map(({ id, base, value }) => `\`${id}\` ${base ?? '—'} → ${value}`);
  const rest = moved.length - maxMoves;
  return [...shown, ...(rest > 0 ? [`+${rest} more`] : [])].join(', ');
}

function indicatorsOf(pkg: DiffPackageReport): DiffIndicatorReport[] {
  return pkg.aspects.flatMap((aspect) => aspect.indicators);
}

function isNewBreach(indicator: DiffIndicatorReport): boolean {
  return indicator.status === 'breach' && indicator.baseStatus !== 'breach';
}
