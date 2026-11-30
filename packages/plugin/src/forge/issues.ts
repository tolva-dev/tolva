export type IssueState = 'open' | 'closed';

export interface Issue {
  number: number;
  url: string;
  title: string;
  body: string;
  labels: string[];
  state: IssueState;
}

/** An issue or a pull request read by number; the two share one numbering. */
export interface IssueDetails extends Issue {
  pull: boolean;
}

export interface IssueInput {
  title: string;
  body: string;
  labels: string[];
}

export type IssueChanges = Partial<IssueInput & { state: IssueState }>;

export interface IssueComment {
  author: string;
  body: string;
  createdAt: string;
}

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

export type SubmittedReviewState = 'commented' | 'approved' | 'changes_requested' | 'dismissed';

/** A review someone submitted on a pull request, on the commit it reviewed. */
export interface SubmittedReview {
  author: string;
  state: SubmittedReviewState;
  commitId: string;
  body: string;
}

export interface ReviewThreadComment {
  author: string;
  path: string;
  /** null once the comment is outdated by later commits. */
  line: number | null;
  commitId: string;
  body: string;
  /** In a review thread someone marked resolved. */
  resolved: boolean;
}
