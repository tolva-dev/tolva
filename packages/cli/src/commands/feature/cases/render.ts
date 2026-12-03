import { agentText } from '@tolva/core';
import type { PullRequest } from '@tolva/forge';
import type { FeatureCases } from './draft.ts';
import type { ProposedFeature } from './proposing.ts';

export interface CasesResult {
  branch: string;
  base: string;
  features: FeatureCases[];
  /** Features goal claims are proposed for, for behavior no claim stated. */
  proposed?: ProposedFeature[];
  /** Each proposed claim left out, with why. */
  dropped?: string[];
  alreadyOpen: boolean;
  agent?: string;
  /** The pull request whose diff the cases were derived from, with `--pr`. */
  pull?: number;
  /** That pull request's head as it was read: the daemon checks each head once. */
  head?: string;
  error?: string;
  stopped?: string;
  pullRequest?: PullRequest;
}

export function renderCases(result: CasesResult): string {
  if (result.alreadyOpen)
    return `A claim cases pull request is already open: ${result.pullRequest?.url}`;
  if (result.features.length === 0 && !result.agent) return nothingToDraft(result);
  if (result.error) return `Drafting by ${result.agent} failed: ${result.error}`;
  if (result.stopped) return `Drafting by ${result.agent} ${result.stopped}`;
  const { proposed = [], dropped = [] } = result;
  const usable = result.features.some((feature) => feature.cases > 0) || proposed.length > 0;
  const next = result.pullRequest
    ? `Opened ${result.pullRequest.url}`
    : usable
      ? `Would open a pull request from ${result.branch}`
      : 'No case was usable; nothing to propose.';
  return [...draftLines({ features: result.features, proposed, dropped }), next].join('\n');
}

/** What a draft kept and dropped: cases per feature, then proposed claims. */
export interface DraftLines {
  features: readonly FeatureCases[];
  proposed: readonly ProposedFeature[];
  dropped: readonly string[];
}

function draftLines({ features, proposed, dropped }: DraftLines): string[] {
  return [
    ...features.flatMap(featureLines),
    ...proposed.flatMap(proposedLines),
    ...dropped.map((reason) => `  dropped proposed claim ${reason}`),
  ];
}

function proposedLines({ feature, path, created, claims }: ProposedFeature): string[] {
  const where = created ? `new goal feature in ${path}` : `goal claims added to ${path}`;
  return [`${feature}: ${where}`, ...claims.map((claim) => `  proposed: ${claim}`)];
}

function nothingToDraft({ base, pull }: CasesResult): string {
  return pull === undefined
    ? `Every claim of the goal and invariant features on ${base} has a case or an open proposal for one.`
    : `#${pull} touches no goal or invariant feature of ${base} with a claim that has no case and no open proposal.`;
}

/** The pull request body: what was drafted, what was dropped, and what merging it means. */
export function casesBody(draft: DraftLines, pull?: number): string {
  return [
    'Cases drafted for the claims of `goal` and `invariant` features that had none.',
    ...(pull === undefined ? [] : [`They are derived from the change in #${pull}.`]),
    ...(draft.proposed.length > 0 ? ['', ...proposedNote] : []),
    '',
    ...draftLines(draft).map(bullet),
    '',
    'Merging this pull request is the approval: `stage:verify` only ever runs cases from the',
    'default branch, so none of these commands runs until it is merged, and then each runs the',
    "pull request head's code under the [runtime trust rules](https://github.com/tolva-dev/tolva/blob/main/docs/design/stages/verify/runtime.md#trust).",
    'Read every command; edit or delete any you would not run on your own machine.',
    '',
  ].join('\n');
}

const proposedNote = [
  '**Proposed claims.** The change adds behavior no claim stated, so this pull request also proposes',
  'claims for it, each with a case, as `goal`: an existing goal feature gains them, or a new feature',
  'file is added. They are proposals, never accepted by tolva: Verify asks the owner to decide on',
  'the feature change (`features/change-needs-owner`), and merging is the approval.',
];

/** A dropped case quotes the model's command, so it is shaped like any model text going out. */
function bullet(line: string): string {
  return line.startsWith('  ') ? `  - ${agentText(line, 'line')}` : `- ${line}`;
}

function featureLines({ feature, path, cases, rejected }: FeatureCases): string[] {
  const kept = cases > 0 ? `${cases} new case(s) in ${path}` : 'no usable case';
  return [`${feature}: ${kept}`, ...rejected.map((reason) => `  dropped ${reason}`)];
}
