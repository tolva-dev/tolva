import type { FailingCheck, LogFiles } from '@tolva/runtime/forge/ci-log-files.ts';
import type { TestRun } from './agent-repair.ts';

/** What a `repair-tests` task is given: the failing checks and their logs, and the local runs. */
export interface RepairInputs {
  logs: LogFiles;
  /** The directory holding the log files, outside the worktree. */
  logDir?: string;
  /** What the `revise.fix` commands printed, and the diff they made. */
  fixOutput: string;
  fixDiff: string;
  /** The `revise.test` run after the fixes, when it is configured. */
  tests?: TestRun;
}

const maxText = 30_000;

/** The task's attachments: the checks with their log files, the fixes, and the test output. */
export function repairAttachments(inputs: RepairInputs): { name: string; text: string }[] {
  const tests = inputs.tests;
  return [
    { name: 'Failing checks', text: checksText(inputs.logs) },
    { name: 'Fix commands output', text: inputs.fixOutput.slice(-maxText) },
    { name: 'Fix commands diff', text: inputs.fixDiff.slice(0, maxText) },
    ...(tests
      ? [
          {
            name: `Test output (${tests.ok ? 'passing' : 'failing'})`,
            text: tests.output.slice(-maxText),
          },
        ]
      : []),
  ].filter((attachment) => attachment.text.trim() !== '');
}

function checksText({ checks, index }: LogFiles): string {
  const lines = checks.map(checkLine);
  return [...lines, ...(index ? [`Index of the log files: ${index}`] : [])].join('\n');
}

function checkLine(check: FailingCheck): string {
  if (!check.file) return `- ${check.name}: no log could be read`;
  const job = `${check.provider} job ${check.job}${check.url ? `, ${check.url}` : ''}`;
  const steps = (check.steps ?? []).map((step) =>
    step.lines ? `${step.name} (lines ${step.lines.start}-${step.lines.end})` : step.name,
  );
  const failing = steps.length > 0 ? `; failing steps: ${steps.join(', ')}` : '';
  return `- ${check.name} (${job}): log ${check.file}${failing}`;
}
