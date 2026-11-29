import { outputOf, type Rule, type Signal } from '@tolva/core';
import { workflows, type Workflow } from '../shared/github-workflows.ts';
import { signalOf } from '../shared/signal.ts';
import { circleciConfig } from './circleci.ts';
import { replaceRunner, replacementRunners, rewriteCommand, rewriteLine } from './fixes.ts';

const legacyVersion = /^version:\s*['"]?2(\.0)?['"]?\s*(#.*)?$/;
const deprecatedCommand = /::(set-output|save-state|set-env|add-path)\b/;
const retiredRunners = Object.keys(replacementRunners);
const runsOn = /^\s*runs-on:\s*['"]?([\w.-]+)/;

export const circleciLegacyConfig: Rule = {
  id: 'ci/circleci-legacy-config',
  summary: 'CircleCI configuration still on version 2.0, which no longer runs',
  aspect: 'reliability',
  severity: 'high',
  uses: [circleciConfig.id],
  brief:
    'Migrate the CircleCI config to version 2.1: set `version: 2.1` and convert the workflows and jobs to the 2.1 syntax, keeping the same jobs, images, steps, and triggers.',
  detect: (input) => {
    const config = outputOf(input, circleciConfig);
    const index = config?.lines.findIndex((line) => legacyVersion.test(line.trim())) ?? -1;
    if (!config || index === -1) return [];
    return [
      signalOf(circleciLegacyConfig, 'ci', {
        target: { kind: 'file', id: config.path },
        location: { path: config.path, startLine: index + 1 },
        message: 'CircleCI config version 2.0 is no longer supported; migrate to 2.1',
        key: [config.path],
        fixable: 'agent',
      }),
    ];
  },
};

export const deprecatedWorkflowCommand: Rule = {
  id: 'ci/deprecated-workflow-command',
  summary: 'Workflow commands GitHub Actions has disabled, such as ::set-output',
  aspect: 'reliability',
  severity: 'medium',
  uses: [workflows.id],
  detect: (input) =>
    outputOf(input, workflows).flatMap((workflow) => matching(workflow, deprecatedCommand)),
  fix: (signal, context) => rewriteLine(signal, context, rewriteCommand),
};

export const retiredRunner: Rule = {
  id: 'ci/retired-runner',
  summary: 'Jobs on GitHub-hosted runner images that have been retired',
  aspect: 'reliability',
  severity: 'medium',
  uses: [workflows.id],
  detect: (input) => outputOf(input, workflows).flatMap(retiredIn),
  fix: (signal, context) => rewriteLine(signal, context, replaceRunner),
};

function matching(workflow: Workflow, pattern: RegExp): Signal[] {
  return workflow.lines.flatMap((line, index) => {
    const command = pattern.exec(line)?.[1];
    if (!command) return [];
    return [
      signalOf(deprecatedWorkflowCommand, 'ci', {
        target: { kind: 'workflow', id: workflow.path },
        location: { path: workflow.path, startLine: index + 1 },
        message: `::${command} is disabled; write to the matching $GITHUB_* file instead`,
        value: { command },
        key: [workflow.path, command, String(index)],
        fixable: 'deterministic',
      }),
    ];
  });
}

function retiredIn(workflow: Workflow): Signal[] {
  return workflow.lines.flatMap((line, index) => {
    const image = runsOn.exec(line)?.[1];
    if (!image || !retiredRunners.includes(image)) return [];
    return [
      signalOf(retiredRunner, 'ci', {
        target: { kind: 'runner', id: image },
        location: { path: workflow.path, startLine: index + 1 },
        message: `${image} runners have been retired`,
        value: { image },
        key: [workflow.path, image, String(index)],
        fixable: 'deterministic',
      }),
    ];
  });
}
