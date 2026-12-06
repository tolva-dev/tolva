import type { ChangeValue, OffsetOutcome, TradeoffDelta, TradeoffOutcome } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { more, plural, table } from '../../../../runtime/report/markdown.ts';
import { intentLines, partLines, requirementLines, sizingLines } from './tradeoff-details.ts';
import { gainLines } from './tradeoff-gains.ts';

const maxRows = 30;

/**
 * Every indicator that moved with its share of the net, the gains beside them, the net, and the
 * offsetting rules.
 */
export function tradeoffSection(input: ReportInput): Section | undefined {
  const { outcome } = input;
  const tradeoff = outcome.tradeoff;
  if (!tradeoff) return undefined;
  const moved = tradeoff.deltas.filter((delta) => delta.delta !== 0);
  return {
    status: tradeoff.class === 'worse' ? 'fail' : tradeoff.decision ? 'pending' : 'info',
    title: 'Trade-off',
    result: `${tradeoff.class} (net ${signed(tradeoff.net)})`,
    body: [
      ...table(
        ['Indicator', 'Base → head', 'Change', 'Scale', 'Weight', 'Net share'],
        [...moved.slice(0, maxRows).map(deltaRow), ...tradeoff.change.map(changeRow)],
      ),
      ...more(moved.length - maxRows, 'indicators'),
      ...partLines(moved.slice(0, maxRows)),
      ...gainLines(input, tradeoff.gains),
      '',
      ...summary(tradeoff, moved),
    ],
  };
}

function deltaRow({ id, base, head, unit, scale, weight, ...each }: TradeoffDelta): string[] {
  const moved = each.delta === null ? '—' : signed(each.delta);
  const beyond = each.relative ? ` (${signed(each.relative.excess)} beyond growth)` : '';
  const absolute = each.relative ? ` (absolute ${signed(each.relative.absolute)})` : '';
  const range = `${base ?? '—'} → ${head} ${unit}`;
  return [`\`${id}\``, range, moved + beyond, `${scale}`, weight, shareOf(each.score) + absolute];
}

function shareOf(score: number | null): string {
  if (score === null) return 'not scored (unmeasured on the base)';
  return `${signed(score)} ${score > 0 ? 'better' : score < 0 ? 'worse' : 'even'}`;
}

function changeRow({ id, unit, value, limit }: ChangeValue): string[] {
  const limited = limit === null ? 'no limit' : `limit ${limit}`;
  return [
    `\`${id}\``,
    value === null ? 'not measured' : `${value} ${unit}`,
    '—',
    limited,
    '—',
    'not scored: its finding is weighed',
  ];
}

function summary(tradeoff: TradeoffOutcome, moved: readonly TradeoffDelta[]): string[] {
  const better = moved.filter((delta) => (delta.score ?? 0) > 0).map((delta) => `\`${delta.id}\``);
  const worse = moved.filter((delta) => (delta.score ?? 0) < 0).map((delta) => `\`${delta.id}\``);
  return [
    `**Up:** ${better.join(', ') || 'nothing'}. **Down:** ${worse.join(', ') || 'nothing'}. **Net:** ${signed(tradeoff.net)}, ${tradeoff.class} (neutral within ±${tradeoff.band}).`,
    ...(moved.length === 0 ? ['', 'No indicator moved.'] : []),
    ...sizingLines(tradeoff.sizing, tradeoff.band),
    ...offsetLines(tradeoff.offsets),
    ...requirementLines(tradeoff.requirements),
    ...loweredLines(tradeoff),
    ...decisionLines(tradeoff),
    ...intentLines(tradeoff.intent),
  ];
}

function offsetLines(offsets: readonly OffsetOutcome[]): string[] {
  if (offsets.length === 0) return ['', 'No offsetting rule in `verify.tradeoff.offsets`.'];
  return ['', ...offsets.map(offsetLine)];
}

function offsetLine({ rule, finding, effect, applied, reason }: OffsetOutcome): string {
  const target = `${finding.map((kind) => `\`${kind}\``).join(', ')} → ${effect ?? 'one step lower'}`;
  return `- Offset ${rule} (${target}): ${applied ? 'applied' : 'not applied'}, ${reason}`;
}

function loweredLines({ lowered }: TradeoffOutcome): string[] {
  if (lowered.length === 0) return [];
  return [
    '',
    `Lowered by an offset (${plural(lowered.length, 'finding')}):`,
    ...lowered.map((each) => `- \`${each.fingerprint}\` ${each.kind}: ${each.because}`),
  ];
}

function decisionLines({ decision }: TradeoffOutcome): string[] {
  if (!decision) return [];
  return [
    '',
    `The trade-off is neutral and no rule settles ${plural(decision.findings.length, 'finding')}: the owner decides whether the change justifies it.`,
  ];
}

function signed(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}
