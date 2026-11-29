import { outputOf, signalOf, type Rule, type Signal } from '@tolva/core';
import { workflows, type Workflow } from '../shared/github-workflows.ts';

export const missingTimeout: Rule = {
  id: 'actions/missing-timeout',
  summary: 'Jobs without timeout-minutes, which run up to six hours when they hang',
  aspect: 'reliability',
  severity: 'low',
  uses: [workflows.id],
  brief:
    'Add timeout-minutes to each listed job: about three times its usual duration, judged from what the job does (a lint job is minutes, a full test suite longer). Change nothing else.',
  detect: (input) => outputOf(input, workflows).flatMap(untimedIn),
};

function untimedIn(workflow: Workflow): Signal[] {
  const jobs = Object.entries(record(workflow.document?.jobs));
  const untimed = jobs
    .filter(([, job]) => !('timeout-minutes' in record(job)) && !('uses' in record(job)))
    .map(([name]) => name);
  if (untimed.length === 0) return [];
  const index = workflow.lines.findIndex((line) => /^jobs:/.test(line));
  return [
    signalOf(missingTimeout, 'actions', {
      target: { kind: 'workflow', id: workflow.path },
      location: { path: workflow.path, startLine: index + 1 },
      message: `Jobs without timeout-minutes: ${untimed.join(', ')}`,
      value: { jobs: untimed },
      key: [workflow.path],
      fixable: 'agent',
    }),
  ];
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}
