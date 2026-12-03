import type { DifferentialOutcome, DifferentialResult } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { table } from '../../../../runtime/report/markdown.ts';
import { recordingLines } from './recordings.ts';

const title = 'Differential checks';

/** Each differential check per input, same or changed, with the diff of each change. */
export function differentialSection(input: ReportInput): Section {
  const differential = input.outcome.differential;
  if (!differential)
    return {
      status: 'none',
      title,
      result: 'none declared',
      body: ['The base branch declares no differential checks (`verify.runtime.differential`).'],
    };
  const notes = differential.notes.map((note) => `- ${note}`);
  if (differential.status === 'skipped')
    return {
      status: 'none',
      title,
      result: 'skipped',
      body: [`Skipped: ${differential.reason ?? ''}`, ...notes],
    };
  const changed = differential.results.filter((result) => result.status === 'changed');
  return {
    status: changed.length > 0 ? 'fail' : notes.length > 0 ? 'info' : 'pass',
    title,
    result: summary(differential, changed.length),
    body: [
      ...resultTable(differential.results),
      ...notes,
      ...changed.filter(hasDiff).flatMap(diffBlock),
      ...recordingLines(differential.results.flatMap((result) => result.recordings ?? [])),
    ],
  };
}

function summary(differential: DifferentialOutcome, changed: number): string {
  const total = differential.results.length;
  return changed > 0
    ? `${changed} of ${total} differ from the base`
    : `${total} of ${total} same as the base`;
}

function resultTable(results: readonly DifferentialResult[]): string[] {
  const rows = results.map((result) => [
    result.name,
    result.input ? `\`${result.input}\`` : '—',
    result.status === 'same' ? 'same' : `changed: ${result.summary ?? ''}`,
  ]);
  return table(['Check', 'Input', 'Result'], rows);
}

/** A change with no output to show, such as a setup failing on the head only, gets no block. */
function hasDiff(result: DifferentialResult): boolean {
  return result.diff.length > 0;
}

function diffBlock(result: DifferentialResult): string[] {
  const fence = fenceFor(result.diff);
  const label = result.input ? `${result.name} · ${result.input}` : result.name;
  return ['', `**${label}** (\`${result.run}\`)`, '', `${fence}diff`, ...result.diff, fence];
}

/** A backtick fence longer than any backtick run in the diff, so output cannot close it. */
function fenceFor(lines: readonly string[]): string {
  const longest = Math.max(
    0,
    ...lines.flatMap((line) => line.match(/`+/g) ?? []).map((run) => run.length),
  );
  return '`'.repeat(Math.max(3, longest + 1));
}
