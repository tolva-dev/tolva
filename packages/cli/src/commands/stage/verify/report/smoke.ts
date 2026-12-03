import { isSmokeRegression, type CaseResult, type SmokeResult } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { table } from '../../../../runtime/report/markdown.ts';
import { caseRecordings, recordingLines } from './recordings.ts';

const title = 'Smoke checks';

/** Each smoke check run on the head (and on the base when the head failed it), or why none ran. */
export function smokeSection(input: ReportInput): Section {
  const smoke = input.outcome.smoke;
  if (!smoke)
    return {
      status: 'none',
      title,
      result: 'none declared',
      body: ['The base branch declares no smoke checks (`verify.runtime.smoke`).'],
    };
  if (smoke.status === 'skipped')
    return { status: 'none', title, result: 'skipped', body: [`Skipped: ${smoke.reason ?? ''}`] };
  const broken = smoke.checks.filter(isSmokeRegression).length;
  const failing = smoke.checks.filter((check) => check.head.status === 'fail').length;
  return {
    status: broken > 0 ? 'fail' : failing > 0 ? 'info' : 'pass',
    title,
    result: smokeResult(smoke.checks, broken),
    body: [...smokeTable(smoke.checks), ...recordingLines(caseRecordings(smoke.checks))],
  };
}

function smokeTable(checks: readonly SmokeResult[]): string[] {
  const rows = checks.map((check) => [
    check.name,
    `\`${check.run}\``,
    resultCell(check.head),
    check.base ? resultCell(check.base) : '—',
  ]);
  return table(['Check', 'Command', 'Head', 'Base'], rows);
}

function resultCell(result: CaseResult): string {
  return result.status === 'pass' ? 'pass' : `fail: ${result.reason ?? ''}`;
}

function smokeResult(checks: readonly SmokeResult[], broken: number): string {
  const passed = checks.filter((check) => check.head.status === 'pass').length;
  const summary = `${passed} of ${checks.length} pass on the head`;
  return broken > 0 ? `${broken} broken by the change, ${summary}` : summary;
}
