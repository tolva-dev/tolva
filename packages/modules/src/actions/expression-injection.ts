import { signalOf, outputOf, type Rule, type Signal } from '@tolva/core';
import { workflows, type Workflow } from '../shared/github-workflows.ts';

/** Contexts an outside contributor controls: titles, bodies, branch names, commit messages. */
const untrusted = [
  'github.event.issue.title',
  'github.event.issue.body',
  'github.event.pull_request.title',
  'github.event.pull_request.body',
  'github.event.pull_request.head.ref',
  'github.event.pull_request.head.label',
  'github.event.comment.body',
  'github.event.review.body',
  'github.event.review_comment.body',
  'github.event.discussion.title',
  'github.event.discussion.body',
  'github.event.head_commit.message',
  'github.event.head_commit.author.name',
  'github.event.head_commit.author.email',
  'github.event.workflow_run.head_branch',
  'github.event.workflow_run.head_commit.message',
  'github.head_ref',
];

export const expressionInjection: Rule = {
  id: 'actions/expression-injection',
  summary: 'Untrusted event fields expanded directly into run scripts',
  aspect: 'security',
  severity: 'high',
  uses: [workflows.id],
  brief:
    'For each finding, pass the expression through an environment variable on the step (env: TITLE: ${{ github.event.issue.title }}) and use the quoted variable ("$TITLE") in the script instead of the expression.',
  detect: (input) => outputOf(input, workflows).flatMap(injectionsIn),
};

function injectionsIn(workflow: Workflow): Signal[] {
  return runScripts(workflow.document).flatMap((script) =>
    expressionsIn(script)
      .filter((expression) => untrusted.some((field) => expression.includes(field)))
      .map((expression) => {
        const index = workflow.lines.findIndex((line) => line.includes(expression));
        return signalOf(expressionInjection, 'actions', {
          target: { kind: 'workflow', id: workflow.path },
          location: { path: workflow.path, startLine: index + 1 },
          message: `\${{ ${expression} }} is expanded into a shell script`,
          value: { expression },
          key: [workflow.path, expression],
          fixable: 'agent',
        });
      }),
  );
}

function runScripts(document: Record<string, unknown> | undefined): string[] {
  const jobs = Object.values(record(document?.jobs));
  return jobs.flatMap((job) => {
    const steps = record(job).steps;
    return Array.isArray(steps)
      ? steps.flatMap((step) =>
          typeof record(step).run === 'string' ? [record(step).run as string] : [],
        )
      : [];
  });
}

function expressionsIn(script: string): string[] {
  return script
    .split('${{')
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf('}}')).trim());
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}
