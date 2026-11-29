import type { Request } from './client.ts';

export interface ReviewComment {
  path: string;
  line: number;
  body: string;
}

export interface ReviewInput {
  commitId: string;
  body: string;
  comments: ReviewComment[];
}

export async function createReview(
  request: Request,
  number: number,
  input: ReviewInput,
): Promise<string> {
  const review = await request<{ html_url: string }>('POST', `/pulls/${number}/reviews`, {
    commit_id: input.commitId,
    event: 'COMMENT',
    body: input.body,
    comments: input.comments.map((comment) => ({ ...comment, side: 'RIGHT' })),
  });
  return review.html_url;
}
