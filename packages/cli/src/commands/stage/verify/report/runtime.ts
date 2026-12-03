import type { CaseResult, ClaimCheck, RuntimeOutcome } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { at, type Links } from '../../../../runtime/report/links.ts';
import { table } from '../../../../runtime/report/markdown.ts';
import { caseRecordings, recordingLines } from './recordings.ts';

const title = 'Claim cases';

/** Each claim case run on the head (and the base for goals), or why none ran. */
export function runtimeSection(input: ReportInput): Section {
  const runtime = input.outcome.runtime;
  if (!runtime)
    return {
      status: 'none',
      title,
      result: 'none declared',
      body: ['The base branch declares no claim cases.'],
    };
  const notes = runtime.notes.map((note) => `- ${note}`);
  if (runtime.status === 'skipped')
    return {
      status: 'none',
      title,
      result: 'skipped',
      body: [`Skipped: ${runtime.reason ?? ''}`, ...notes],
    };
  const broken = runtime.claims.filter((c) => c.status === 'invariant' && c.head.status === 'fail');
  return {
    status: broken.length > 0 ? 'fail' : notes.length > 0 ? 'info' : 'pass',
    title,
    result: runtimeResult(runtime, broken.length),
    body: [
      ...claimTable(input, runtime.claims),
      ...(notes.length > 0 ? ['', ...notes] : []),
      ...recordingLines(caseRecordings(runtime.claims)),
    ],
  };
}

function claimTable(links: Links, claims: readonly ClaimCheck[]): string[] {
  const rows = claims.map((c) => [
    `\`${c.feature}\` (${c.status})`,
    c.claim,
    `\`${c.run}\``,
    resultCell(c.head),
    c.base ? resultCell(c.base) : '—',
    at(links, c.path),
  ]);
  return table(['Feature', 'Claim', 'Command', 'Head', 'Base', 'Declared in'], rows);
}

function resultCell(result: CaseResult): string {
  const judged = result.judgedBy ? ` (judged by ${result.judgedBy})` : '';
  if (result.status === 'pass') return `pass${judged}`;
  return `${result.status}: ${result.reason ?? ''}${judged}`;
}

function runtimeResult(runtime: RuntimeOutcome, broken: number): string {
  const passed = runtime.claims.filter((c) => c.head.status === 'pass').length;
  const summary = `${passed} of ${runtime.claims.length} pass on the head`;
  return broken > 0 ? `${broken} invariant claim(s) broken, ${summary}` : summary;
}
