import type { ReviewInput, SubmittedReview, SubmittedReviewState } from '@tolva/forge';
import type { Request } from './client.ts';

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

/** Submitted reviews; a pending review, which only its author sees, is left out. */
export async function submittedReviews(
  request: Request,
  number: number,
): Promise<SubmittedReview[]> {
  const reviews = await request<ReviewResponse[]>('GET', `/pulls/${number}/reviews?per_page=100`);
  return reviews
    .filter((review) => review.state !== 'PENDING')
    .map((review) => ({
      author: review.user?.login ?? '',
      state: review.state.toLowerCase() as SubmittedReviewState,
      commitId: review.commit_id ?? '',
      body: review.body ?? '',
    }));
}

interface ReviewResponse {
  user: { login: string } | null;
  state: string;
  commit_id: string | null;
  body: string | null;
}
