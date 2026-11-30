import { discussingLabel, isOwn, type DecisionComment } from '@tolva/core';
import type { ForgeView, Issue } from '@tolva/forge';
import { authorsWhoWrite } from '../../../runtime/stage/answers.ts';
import { discussedIdeas, roundDue } from './ideas.ts';

/** How many ideas in discussion are due a round, as `stage:build` would judge each of them. */
export async function discussionsDue(forge: ForgeView): Promise<number> {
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
