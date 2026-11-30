import type { TransitionFinding } from '@tolva/core';
import type { ChangedFile } from '../change-summary.ts';
import type { ReportInput, Section } from './input.ts';
import { plural, table } from '../../../../runtime/report/markdown.ts';

/** The diff budget with counted and uncounted lines apart, and how tests changed. */
export function transitionSection({ outcome, change }: ReportInput): Section {
  const { findings } = outcome.transition;
  const written = linesOf(change.files.filter((file) => file.counted));
  const generated = linesOf(change.files) - written;
  const budget = change.budget === null ? 'no budget for this origin' : `budget ${change.budget}`;
  return {
    status: statusOf(findings),
    title: 'Transition',
    result:
      findings.length === 0
        ? `pass (${written} lines of product code, ${budget})`
        : plural(findings.length, 'finding'),
    body: [
      ...table(
        ['Measure', 'Value'],
        [
          ['Product code lines', `${written} (${budget})`],
          ['Tests, documentation, generated files, lockfiles', `${generated} lines, not counted`],
          ['Files changed', `${change.files.length}`],
          ['Test files changed', `${change.files.filter((file) => file.test).length}`],
        ],
      ),
      ...(findings.length > 0 ? ['', ...findings.map(findingLine)] : []),
    ],
  };
}

function statusOf(findings: readonly TransitionFinding[]): Section['status'] {
  if (findings.some((finding) => finding.check !== 'test-tampering')) return 'fail';
  return findings.length > 0 ? 'info' : 'pass';
}

function findingLine(finding: TransitionFinding): string {
  return `- ${finding.path ? `\`${finding.path}\` ` : ''}${finding.message}`;
}

function linesOf(files: readonly ChangedFile[]): number {
  return files.reduce((sum, file) => sum + file.added + file.removed, 0);
}
