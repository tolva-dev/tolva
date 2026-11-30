import { agentText } from '@tolva/core';
import type { PullRequest } from '@tolva/forge';
import type { FeatureCases } from './draft.ts';

export interface CasesResult {
  branch: string;
  base: string;
  features: FeatureCases[];
  alreadyOpen: boolean;
  agent?: string;
  error?: string;
  stopped?: string;
  pullRequest?: PullRequest;
}

export function renderCases(result: CasesResult): string {
  if (result.alreadyOpen)
    return `A claim cases pull request is already open: ${result.pullRequest?.url}`;
  if (result.features.length === 0 && !result.agent)
    return `Every goal and invariant feature on ${result.base} has claim cases.`;
  if (result.error) return `Drafting by ${result.agent} failed: ${result.error}`;
  if (result.stopped) return `Drafting by ${result.agent} ${result.stopped}`;
  const next = result.pullRequest
    ? `Opened ${result.pullRequest.url}`
    : result.features.some((feature) => feature.cases > 0)
      ? `Would open a pull request from ${result.branch}`
      : 'No case was usable; nothing to propose.';
  return [...result.features.flatMap(featureLines), next].join('\n');
}

/** The pull request body: what was drafted, what was dropped, and what merging it means. */
export function casesBody(features: readonly FeatureCases[]): string {
  return [
    'Claim cases drafted for `goal` and `invariant` features that had none.',
    '',
    ...features.flatMap(featureLines).map(bullet),
    '',
    'Merging this pull request is the approval: `stage:verify` only ever runs cases from the',
    'default branch, so none of these commands runs until it is merged, and then each runs the',
    "pull request head's code under the [runtime trust rules](https://github.com/tolva-dev/tolva/blob/main/docs/design/stages/verify/runtime.md#trust).",
    'Read every command; edit or delete any you would not run on your own machine.',
    '',
  ].join('\n');
}

/** A dropped case quotes the model's command, so it is shaped like any model text going out. */
function bullet(line: string): string {
  return line.startsWith('  ') ? `  - ${agentText(line, 'line')}` : `- ${line}`;
}

function featureLines({ feature, path, cases, rejected }: FeatureCases): string[] {
  const kept = cases > 0 ? `${cases} case(s) in ${path}` : 'no usable case';
  return [`${feature}: ${kept}`, ...rejected.map((reason) => `  dropped ${reason}`)];
}
