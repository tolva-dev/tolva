import type {
  ReviewComment,
  ReviewInput,
  ReviewThreadComment,
  SubmittedReview,
} from '@tolva/forge';
import type { Request } from './client.ts';
import { bodyOf, type CommentResponse } from './comments.ts';
import { paged } from './pages.ts';
import type { Participant, PullRequestResponse } from './pull-requests.ts';

/**
 * A review as Bitbucket holds one: an inline comment per line comment, then a comment with the
 * body, which lists the comments Bitbucket placed on no line.
 */
export async function createReview(
  request: Request,
  number: number,
  input: ReviewInput,
  fallbackUrl: string,
): Promise<string> {
  const refused = await Promise.all(
    input.comments.map((comment) => lineComment(request, number, comment)),
  );
  const raw = [input.body, ...refused.filter((line) => line !== undefined)].join('\n');
  const posted = await request<CommentResponse>('POST', `/pullrequests/${number}/comments`, {
    content: { raw },
  });
  return posted.links?.html?.href ?? `${fallbackUrl}#comment-${posted.id}`;
}

/** Approvals and change requests of the participants; they name no commit. */
export async function participantReviews(
  request: Request,
  number: number,
): Promise<SubmittedReview[]> {
  const { participants = [] } = await request<PullRequestResponse>(
    'GET',
    `/pullrequests/${number}`,
  );
  return participants.flatMap(reviewOf);
}

/** Inline comments, with whether their thread is resolved; an outdated one has no line. */
export async function inlineComments(
  request: Request,
  number: number,
): Promise<ReviewThreadComment[]> {
  const path = `/pullrequests/${number}/comments?pagelen=100`;
  const found = await paged<CommentResponse>(request, path, 500);
  return found
    .filter((each) => each.inline && !each.deleted)
    .map((each) => ({
      author: each.user?.nickname ?? '',
      path: each.inline?.path ?? '',
      line: each.inline?.outdated ? null : (each.inline?.to ?? null),
      commitId: '',
      body: bodyOf(each),
      resolved: Boolean(each.resolution),
    }));
}

function reviewOf(participant: Participant): SubmittedReview[] {
  const state = participant.state ?? (participant.approved ? 'approved' : null);
  if (!state) return [];
  return [{ author: participant.user?.nickname ?? '', state, commitId: '', body: '' }];
}

/** Posts the comment on its line; when Bitbucket refuses it, the line that lists it instead. */
async function lineComment(
  request: Request,
  number: number,
  { path, line, body }: ReviewComment,
): Promise<string | undefined> {
  const inline = { content: { raw: body }, inline: { path, to: line } };
  return request('POST', `/pullrequests/${number}/comments`, inline).then(
    () => undefined,
    () => `- \`${path}:${line}\`: ${body}`,
  );
}
