import {
  casesPath,
  featurePath,
  renderFeature,
  withFeatureClaims,
  type ClaimProposal,
  type FeatureFile,
} from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { casesContent } from './coverage.ts';

/** What proposing claims needs: the default branch's features, and the open proposals' coverage. */
export interface Proposing {
  known: readonly FeatureFile[];
  covered: (feature: string) => boolean;
  read: (path: string) => Promise<string | undefined>;
}

/** A feature the draft proposes claims for, as the result and the pull request name it. */
export interface ProposedFeature {
  feature: string;
  path: string;
  created: boolean;
  claims: string[];
}

/** Whether `feature:cases` proposes claims: with `--pr`, the repository's opt-in, not tolva's own branches. */
export function proposesClaims(
  propose: boolean | undefined,
  details: { headRef: string } | undefined,
): boolean {
  return propose === true && details !== undefined && !details.headRef.startsWith('tolva/');
}

/**
 * The drafted files with each proposal added: its feature file written as `goal` (whole when new,
 * the claims appended otherwise) and its cases appended to its cases file.
 */
export async function withProposals(
  files: readonly FileChange[],
  proposals: readonly ClaimProposal[],
  proposing: Proposing,
): Promise<FileChange[]> {
  return proposals.reduce(
    async (done, proposal) => {
      const changes = await done;
      const known = proposing.known.find((feature) => feature.id === proposal.feature);
      const path = known?.path ?? featurePath(proposal.feature);
      const cases = casesPath(path);
      const existing = changes.find((change) => change.path === cases)?.content;
      const text = existing ?? (await proposing.read(cases));
      const added = [
        { path, content: featureContent(proposal, known) },
        { path: cases, content: casesContent(text, proposal.cases) },
      ];
      return [...changes.filter((change) => change.path !== cases), ...added];
    },
    Promise.resolve([...files]),
  );
}

/** Pure: each proposal as the result names it. */
export function proposedOf(
  proposals: readonly ClaimProposal[],
  known: readonly FeatureFile[],
): ProposedFeature[] {
  return proposals.map(({ feature, created, claims }) => ({
    ...{ feature, created, claims },
    path: known.find((each) => each.id === feature)?.path ?? featurePath(feature),
  }));
}

function featureContent(proposal: ClaimProposal, known: FeatureFile | undefined): string {
  if (known) return withFeatureClaims(known.text, 'goal', proposal.claims);
  const { feature: id, title, claims } = proposal;
  return renderFeature({ id, status: 'goal', title, description: '', claims });
}
