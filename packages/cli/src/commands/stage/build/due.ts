import {
  discussingLabel,
  featuresGoalLabel,
  isOwn,
  specApprovedLabel,
  type DecisionComment,
} from '@tolva/core';
import type { ForgeView, Issue } from '@tolva/forge';
import { authorsWhoWrite } from '../../../runtime/stage/answers.ts';
import { approvedIdeas, featureStep, stepDue } from './feature-step.ts';
import { discussedIdeas, goalIdeas, roundDue } from './ideas.ts';

/**
 * How many ideas are due a step, as `stage:build` would judge each of them: a round on an idea in
 * discussion, the next feature step on an approved one, or planning on one whose features are goal.
 */
export async function discussionsDue(forge: ForgeView): Promise<number> {
  const plans = goalIdeas(await forge.openIssues(featuresGoalLabel)).length;
  return (await roundsDue(forge)) + (await featureStepsDue(forge)) + plans;
}

async function featureStepsDue(forge: ForgeView): Promise<number> {
  const approved = approvedIdeas(await forge.openIssues(specApprovedLabel));
  if (approved.length === 0) return 0;
  const [open, closed] = await Promise.all([forge.openPullRequests(), forge.closedPullRequests()]);
  return approved.filter((idea) => stepDue(featureStep(idea, open, closed))).length;
}

async function roundsDue(forge: ForgeView): Promise<number> {
  const ideas = discussedIdeas(await forge.openIssues(discussingLabel));
  const due = await Promise.all(
    ideas.map(async (idea) => {
      const { comments, writers } = await discussionOf(forge, idea);
      return roundDue(idea, comments, writers);
    }),
  );
  return due.filter(Boolean).length;
}

/** An idea's comments, and which of the people who wrote them have write access. */
export async function discussionOf(
  forge: ForgeView,
  idea: Issue,
): Promise<{ comments: DecisionComment[]; writers: ReadonlySet<string> }> {
  const comments = await forge.issueComments(idea.number);
  const people = comments.filter((comment) => !isOwn(comment.body));
  return { comments, writers: await authorsWhoWrite(forge, people) };
}
