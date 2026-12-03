import { fenceFor } from '../outbound/fence-for.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import { differenceFingerprint, type DifferentialResult } from './differential-findings.ts';
import { isAccepted, type Judged } from './verdicts.ts';

/** Where an unexplained difference was let through or caught. */
export type DifferenceSource = { kind: 'accepted'; pull: number } | { kind: 'guard'; rule: string };

/** A Build idea for one unexplained difference; the fingerprint keeps one open idea per difference. */
export interface DifferenceIdea {
  fingerprint: string;
  title: string;
  body: string;
}

/** The changed results whose `runtime/behavior-changed` finding a person accepted. */
export function acceptedDifferences(
  results: readonly DifferentialResult[],
  findings: readonly Judged[],
): DifferentialResult[] {
  const accepted = new Set(findings.filter(isAccepted).map((finding) => finding.fingerprint));
  return results.filter(
    (result) => result.status === 'changed' && accepted.has(differenceFingerprint(result)),
  );
}

/** One idea per changed result: the check, its input, both outputs, and the diff, all as data. */
export function differenceIdeas(
  results: readonly DifferentialResult[],
  source: DifferenceSource,
): DifferenceIdea[] {
  return results.filter((result) => result.status === 'changed').map((r) => ideaOf(r, source));
}

function ideaOf(result: DifferentialResult, source: DifferenceSource): DifferenceIdea {
  const on = result.input ? ` on ${result.input}` : '';
  return {
    fingerprint: fingerprint('differential/idea', result.name, result.input ?? '', ...result.diff),
    title: `Explain the behavior change of ${result.name}${on}`,
    body: [lead(source), facts(result), ...outputs(result)].join('\n\n'),
  };
}

function lead(source: DifferenceSource): string {
  const where =
    source.kind === 'accepted'
      ? `#${source.pull} was accepted with it`
      : `Improve's behavior guard refused a \`${source.rule}\` fix over it`;
  return `A differential check found a difference no one explained: ${where}. Decide whether the new behavior is intended, and if so, describe it.`;
}

function facts(result: DifferentialResult): string {
  return [
    `- Check: \`${result.name}\``,
    `- Command: \`${result.run}\``,
    ...(result.input ? [`- Input: \`${result.input}\``] : []),
    `- Difference: ${result.summary ?? 'output differs'}`,
  ].join('\n');
}

function outputs(result: DifferentialResult): string[] {
  const sides = result.outputs
    ? [block('Base', result.outputs.base), block('Head', result.outputs.head)]
    : [];
  return [...sides, block('Diff', result.diff.join('\n'), 'diff')];
}

function block(heading: string, text: string, info = 'text'): string {
  const lines = withoutTrailingNewlines(text).split('\n');
  const fence = fenceFor(lines);
  return [`### ${heading}`, '', `${fence}${info}`, ...lines, fence].join('\n');
}

function withoutTrailingNewlines(text: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === '\n') end -= 1;
  return text.slice(0, end);
}
