import { fingerprint, outputOf, type Rule, type Signal } from '@tolva/core';
import { lineOf, workflows, type Workflow } from '../shared/github-workflows.ts';

export const missingPermissions: Rule = {
  id: 'actions/missing-permissions',
  summary: 'Workflows whose jobs run with the default token permissions',
  aspect: 'security',
  severity: 'medium',
  uses: [workflows.id],
  brief:
    'Declare the least token permissions each workflow needs: a top-level `permissions: contents: read` (or `{}`), and job-level permissions only for jobs that write.',
  detect: (input) => outputOf(input, workflows).flatMap(missingIn),
};

function missingIn(workflow: Workflow): Signal[] {
  const document = workflow.document;
  if (!document || 'permissions' in document) return [];
  const jobs = Object.entries(asRecord(document.jobs));
  const unscoped = jobs
    .filter(([, job]) => !('permissions' in asRecord(job)))
    .map(([name]) => name);
  if (unscoped.length === 0) return [];
  return [
    {
      rule: missingPermissions.id,
      module: 'actions',
      severity: missingPermissions.severity,
      target: { kind: 'workflow', id: workflow.path },
      location: { path: workflow.path, startLine: lineOf(workflow, /^jobs:/) },
      message: `Jobs without declared permissions: ${unscoped.join(', ')}`,
      value: { jobs: unscoped },
      fingerprint: fingerprint(missingPermissions.id, workflow.path),
      fixable: 'agent',
    },
  ];
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}
