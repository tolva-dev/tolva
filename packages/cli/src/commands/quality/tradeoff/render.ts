import type { AspectScore, RepositoryTradeoff } from '@tolva/core';
import type { TradeoffView } from './index.ts';

/** The aspects table, the net and its trend, the movers, who paid, and the last merges. */
export function renderTradeoff(view: TradeoffView): string {
  if (view.commits === 0)
    return 'No recorded history yet; run quality:record on the default branch';
  return [
    renderAspects(view),
    ...section(
      'Biggest movers:',
      view.movers.map(
        (m) =>
          `  ${m.id.padEnd(40)}${`${m.from ?? '-'} → ${m.to ?? '-'} ${m.unit}`.padEnd(24)}${signed(m.score)}`,
      ),
    ),
    ...section(
      'Merges:',
      view.merges.map(
        (m) =>
          `  #${String(m.pull).padEnd(6)}${signed(m.net).padStart(7)}  ${m.class.padEnd(9)}${m.mergedAt}`,
      ),
    ),
  ].join('\n\n');
}

/** The net with its class and trend, one line per aspect, and which aspect paid for which. */
export function renderAspects(
  tradeoff: Pick<RepositoryTradeoff, 'commits' | 'net' | 'class' | 'trend' | 'aspects' | 'payers'>,
): string {
  const trend = tradeoff.trend
    ? `, trend ${tradeoff.trend.heading} (${signed(tradeoff.trend.slope)}/commit)`
    : '';
  const header = `Aspects over the last ${tradeoff.commits} recorded commits: net ${signed(tradeoff.net)} ${tradeoff.class}${trend}`;
  const payers = tradeoff.payers.map(
    (p) =>
      `  ${p.gainer} ${signed(p.gain)} paid by ${p.payer} ${signed(p.cost)} (${p.opposite} opposite moves)`,
  );
  return [header, ...tradeoff.aspects.map(aspectLine), ...payers].join('\n');
}

function aspectLine(aspect: AspectScore): string {
  const name = `${aspect.aspect} (${aspect.weight})`.padEnd(34);
  return `  ${name}${signed(aspect.score).padStart(7)}  ${aspect.trend?.heading ?? '-'}`;
}

function section(title: string, lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : [[title, ...lines].join('\n')];
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}
