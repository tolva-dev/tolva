import {
  continues,
  featuresProposedLabel,
  writeEffect,
  type Effect,
  type Write,
} from '@tolva/core';
import type { ClosedPullRequest, Issue, OpenPullRequest } from '@tolva/forge';
import { throwFailure } from '../../../runtime/writer/writer.ts';
import { featureStep, type FeatureStep } from './feature-step.ts';
import { mergedWrites, proposedWrite } from './feature-writes.ts';
import type { IdeaRound, IdeaRun } from './idea.ts';
import { proposeFeatures } from './propose.ts';
import { stoppedReason } from './round.ts';
import { recordedSpec } from './spec-draft.ts';

/** What the approved ideas of a run share: the default branch and its pull requests, read once. */
export interface ApprovedRun extends IdeaRun {
  base: string;
  pulls(): Promise<{ open: OpenPullRequest[]; closed: ClosedPullRequest[] }>;
}

export type Built = { idea: IdeaRound; effects: Effect[] };

/** One approved idea: propose its features, mark the open pull request, or note its merge. */
export async function buildApproved(idea: Issue, run: ApprovedRun): Promise<Built> {
  const { open, closed } = await run.pulls();
  const step = featureStep(idea, open, closed);
  if (step.kind === 'propose') return proposeFeatures(idea, run);
  return steps[step.kind](idea, step.pull, run);
}

type Step = (idea: Issue, pull: number, run: ApprovedRun) => Promise<Built>;

const steps: Record<Exclude<FeatureStep['kind'], 'propose'>, Step> = {
  label: (idea, pull, run) =>
    writeStep(idea, [proposedWrite(idea)], run, { outcome: 'features-proposed', pull }),
  merged: (idea, pull, run) => {
    const ids = recordedSpec(idea.body)?.draft.acceptanceClaims.map(({ feature }) => feature);
    const writes = mergedWrites(idea, pull, [...new Set(ids)]);
    return writeStep(idea, writes, run, { outcome: 'features-merged', pull });
  },
  open: async (idea, pull) => waiting(idea, pull, `feature pull request #${pull} is open`),
  closed: async (idea, pull) =>
    waiting(
      idea,
      pull,
      `feature pull request #${pull} was closed unmerged; ` +
        `removing \`${featuresProposedLabel}\` proposes the features again`,
    ),
};

/** The writes of one step; a stale or held write defers the idea to the next run. */
export async function writeStep(
  idea: Issue,
  writes: Write[],
  run: IdeaRun,
  done: Omit<IdeaRound, 'number'>,
): Promise<Built> {
  const records = await run.writer.write(writes);
  throwFailure(records);
  const effects = records.map(writeEffect);
  const stopped = records.find((record) => !continues(record.outcome));
  const outcome = stopped ? { outcome: 'deferred' as const, reason: stoppedReason(stopped) } : done;
  return { idea: { number: idea.number, ...outcome }, effects };
}

function waiting(idea: Issue, pull: number, reason: string): Built {
  return { idea: { number: idea.number, outcome: 'waiting', pull, reason }, effects: [] };
}
