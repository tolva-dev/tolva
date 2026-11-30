import { readFeatures, writeEffect, type FileSystem } from '@tolva/core';
import { commitAuthor, type Issue } from '@tolva/forge';
import { commitFiles, type FileChange } from '../../../runtime/git/git-commit.ts';
import { remoteBranch } from '../../../runtime/git/remote-branch.ts';
import { plannedProposal, proposalWrites, proposedBy } from '../../../runtime/writer/proposal.ts';
import type { ApprovedRun, Built } from './approved.ts';
import { writeStep } from './approved.ts';
import { featureFiles, type FeatureFile } from './feature-files.ts';
import { featuresBranch } from './feature-step.ts';
import { featuresPull, proposedWrite } from './feature-writes.ts';
import { recordedSpec } from './spec-draft.ts';

/**
 * Opens the pull request that adds an approved spec's claims to the feature files, from a commit
 * on the default branch as the forge's identity, then labels the idea so it is opened once.
 */
export async function proposeFeatures(idea: Issue, run: ApprovedRun): Promise<Built> {
  const recorded = recordedSpec(idea.body);
  if (!recorded) return skipped(idea, 'the spec draft in the body does not match its revision');
  const { changes, features } = featureFiles(
    recorded.draft,
    await featuresAt((await run.model()).fs),
  );
  if (changes.length === 0) return skipped(idea, 'the spec adds nothing to the features');
  const branch = featuresBranch(idea.number);
  const spec = recorded.spec;
  if (run.ctx.dryRun)
    return {
      idea: { number: idea.number, outcome: 'planned', spec },
      effects: plannedProposal(branch),
    };
  const pull = featuresPull(idea, recorded, features);
  const commit = await commitOf(run, changes, `${pull.title}\n\nRefs #${idea.number}`);
  const remote = await remoteBranch(run.ctx.cwd, branch);
  const proposal = { branch, commit, remote, base: run.base, ...pull };
  const source = { command: 'stage:build', action: 'propose' };
  const records = await run.writer.write(proposalWrites(proposal, source));
  const proposed = proposedBy(records);
  const effects = records.map(writeEffect);
  if (proposed.outcome !== 'opened')
    return { idea: { number: idea.number, outcome: 'deferred', reason: proposed.reason }, effects };
  const done = { outcome: 'features-proposed' as const, pull: proposed.number, spec };
  const labeled = await writeStep(idea, [proposedWrite(idea)], run, done);
  return { ...labeled, effects: [...effects, ...labeled.effects] };
}

/** The feature files on the default branch, each with its text. */
async function featuresAt(fs: FileSystem): Promise<FeatureFile[]> {
  const features = await readFeatures(fs);
  const texts = await Promise.all(features.map((feature) => fs.read(feature.path)));
  return features.map((feature, index) => ({ ...feature, text: texts[index] ?? '' }));
}

async function commitOf(run: ApprovedRun, changes: FileChange[], message: string) {
  const head = await run.head();
  return commitFiles(run.ctx.cwd, head, changes, message, commitAuthor(run.forge.identity));
}

function skipped(idea: Issue, reason: string): Built {
  return { idea: { number: idea.number, outcome: 'skipped', reason }, effects: [] };
}
