import type {
  ReviewComment,
  ReviewInput,
  ReviewThreadComment,
  SubmittedReview,
} from '@tolva/forge';
import type { Request } from './client.ts';
import type { MergeRequestResponse } from './merge-requests.ts';

interface DiscussionNote {
  type: string | null;
  body: string;
  author: { username: string } | null;
  resolved?: boolean;
  position?: { new_path: string; new_line: number | null; head_sha: string };
}

/**
 * A review as GitLab holds one: a diff discussion per line comment on the merge request's latest
 * diff, then a note with the body, which lists the comments GitLab placed on no diff line.
 */
export async function createReview(
  request: Request,
  number: number,
  input: ReviewInput,
  noteUrl: (id: number) => string,
): Promise<string> {
  const { diff_refs: refs } = await request<MergeRequestResponse>(
    'GET',
    `/merge_requests/${number}`,
  );
  const placed = await Promise.all(
    input.comments.map((comment) => lineComment(request, number, comment, refs)),
  );
  const unplaced = input.comments.filter((_, index) => !placed[index]);
  const body = [input.body, ...unplaced.map((c) => `- \`${c.path}:${c.line}\`: ${c.body}`)];
  const note = await request<{ id: number }>('POST', `/merge_requests/${number}/notes`, {
    body: body.join('\n'),
  });
  return noteUrl(note.id);
}

/** Approvals, GitLab's only submitted reviews; they name no commit. */
export async function approvals(request: Request, number: number): Promise<SubmittedReview[]> {
  const { approved_by: approved = [] } = await request<{
    approved_by?: { user: { username: string } }[];
  }>('GET', `/merge_requests/${number}/approvals`);
  return approved.map(({ user }) => ({
    author: user.username,
    state: 'approved',
    commitId: '',
    body: '',
  }));
}

/** Notes on diff lines, with whether their discussion is resolved. */
export async function diffNotes(request: Request, number: number): Promise<ReviewThreadComment[]> {
  const discussions = await request<{ notes: DiscussionNote[] }[]>(
    'GET',
    `/merge_requests/${number}/discussions?per_page=100`,
  );
  return discussions
    .flatMap((discussion) => discussion.notes)
    .filter((note) => note.type === 'DiffNote' && note.position)
    .map((note) => ({
      author: note.author?.username ?? '',
      path: note.position?.new_path ?? '',
      line: note.position?.new_line ?? null,
      commitId: note.position?.head_sha ?? '',
      body: note.body,
      resolved: Boolean(note.resolved),
    }));
}

async function lineComment(
  request: Request,
  number: number,
  comment: ReviewComment,
  refs: MergeRequestResponse['diff_refs'],
): Promise<boolean> {
  if (!refs) return false;
  const position = {
    position_type: 'text',
    ...refs,
    new_path: comment.path,
    new_line: comment.line,
  };
  return request('POST', `/merge_requests/${number}/discussions`, { body: comment.body, position })
    .then(() => true)
    .catch(() => false);
}
