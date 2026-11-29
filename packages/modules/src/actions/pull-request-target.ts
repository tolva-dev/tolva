import { fingerprint, outputOf, type Rule, type Signal } from '@tolva/core';
import { lineOf, workflows, type Workflow } from '../shared/github-workflows.ts';

const untrustedRef = /github\.event\.pull_request\.head\.(sha|ref)|github\.head_ref/;

export const pullRequestTargetCheckout: Rule = {
  id: 'actions/pull-request-target-checkout',
  summary: 'pull_request_target workflows that check out untrusted pull request code',
  aspect: 'security',
  severity: 'high',
  uses: [workflows.id],
  brief:
    'Stop the workflow from running pull request code with secrets: use `pull_request` when it needs no secrets, or check out only the base and treat the pull request as data.',
  detect: (input) => outputOf(input, workflows).flatMap(checkoutsIn),
};

function checkoutsIn(workflow: Workflow): Signal[] {
  if (!triggeredByPullRequestTarget(workflow.document?.on)) return [];
  if (!workflow.lines.some((line) => /ref:/.test(line) && untrustedRef.test(line))) return [];
  return [
    {
      rule: pullRequestTargetCheckout.id,
      module: 'actions',
      severity: pullRequestTargetCheckout.severity,
      target: { kind: 'workflow', id: workflow.path },
      location: { path: workflow.path, startLine: lineOf(workflow, untrustedRef) },
      message: 'pull_request_target checks out pull request code with access to secrets',
      value: {},
      fingerprint: fingerprint(pullRequestTargetCheckout.id, workflow.path),
      fixable: 'agent',
    },
  ];
}

function triggeredByPullRequestTarget(on: unknown): boolean {
  if (typeof on === 'string') return on === 'pull_request_target';
  if (Array.isArray(on)) return on.includes('pull_request_target');
  return typeof on === 'object' && on !== null && 'pull_request_target' in on;
}
