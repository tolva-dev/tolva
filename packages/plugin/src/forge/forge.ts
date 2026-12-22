import type { ForgeApi } from '../providers.ts';
import type { ChangeFeed } from './changes.ts';
import type { Identity } from './identity.ts';
import type {
  Issue,
  IssueChanges,
  IssueComment,
  IssueDetails,
  IssueInput,
  ReviewInput,
  ReviewThreadComment,
  SubmittedReview,
} from './issues.ts';
import type {
  ClosedPullRequest,
  CompareFile,
  MergeResult,
  OpenPullRequest,
  PullRequest,
  PullRequestDetails,
  PullRequestInput,
  ReleaseInput,
} from './pulls.ts';
import type { PushTarget } from './push.ts';
import type { ForgeQuota } from './quota.ts';
import type { RepoRef } from './repo.ts';
import type { CheckRunInput, Gate, GateState } from './state.ts';
import type { ForgeSite } from './web.ts';

/** A label as the forge creates it: `color` is six hex digits without `#`. */
export interface LabelSpec {
  name: string;
  color: string;
  description: string;
}

/**
 * Which of the two a shared number names, where the caller knows: a forge that numbers pull
 * requests and issues apart reads it, and one that shares the numbers may ignore it.
 */
export type ThreadKind = 'pull' | 'issue';

/** One repository on a forge, in normalized values; a forge plugin implements it. */
export interface Forge extends ForgeSite {
  repo: RepoRef;
  /** Who the forge acts as, when it was resolved from the owner's configuration. */
  identity?: Identity;
  defaultBranch(): Promise<string>;
  findOpenPullRequest(head: string): Promise<PullRequest | undefined>;
  createPullRequest(input: PullRequestInput): Promise<PullRequest>;
  pullRequest(number: number): Promise<PullRequestDetails>;
  /** The gates on a head: commit statuses and check runs alike. */
  checks(sha: string): Promise<Gate[]>;
  setStatus(sha: string, context: string, state: GateState, description: string): Promise<void>;
  /**
   * Creates or updates the check run with this name on the head and returns its URL. Present only
   * when the identity may post check runs; without it the writer posts a commit status instead.
   */
  setCheckRun?(run: CheckRunInput): Promise<string>;
  upsertComment(number: number, marker: string, body: string, kind?: ThreadKind): Promise<string>;
  /** Authenticated reads of the forge's API, for the plugins of a CI the forge hosts. */
  api?: ForgeApi;
  updateBranch(number: number, expectedHead: string): Promise<void>;
  merge(number: number, sha: string, title: string): Promise<MergeResult>;
  /** Closes the pull request unmerged. Without it, tolva cannot close a change it rejected. */
  closePullRequest?(number: number): Promise<void>;
  addLabels(number: number, labels: string[], kind?: ThreadKind): Promise<void>;
  removeLabel(number: number, label: string, kind?: ThreadKind): Promise<void>;
  /**
   * Creates the labels the repository does not have yet, with their color and description; one it
   * has is left as it is. Without it, adding a missing label creates it as the forge's default.
   */
  ensureLabels?(labels: readonly LabelSpec[]): Promise<void>;
  createIssue(input: IssueInput): Promise<Issue>;
  updateIssue(number: number, changes: IssueChanges): Promise<Issue>;
  /** The issue or pull request with this number. */
  issue(number: number, kind?: ThreadKind): Promise<IssueDetails>;
  /** Open issues carrying the label. */
  openIssues(label: string): Promise<Issue[]>;
  /** Issues carrying the label in any state, most recently created first, up to a hundred. */
  labeledIssues(label: string): Promise<Issue[]>;
  /** The issue carrying the label whose body contains the marker, preferring an open one. */
  findIssue(marker: string, label: string): Promise<Issue | undefined>;
  createReview(number: number, input: ReviewInput): Promise<string>;
  compare(slug: string, base: string, head: string): Promise<CompareFile[]>;
  resolveRef(slug: string, ref: string): Promise<string | undefined>;
  latestRelease(slug: string): Promise<string | undefined>;
  /** The open issue or pull request labeled `tolva:hold`, the owner's stop switch, if any. */
  hold(): Promise<number | undefined>;
  openPullRequests(): Promise<OpenPullRequest[]>;
  closedPullRequests(): Promise<ClosedPullRequest[]>;
  comment(number: number, body: string, kind?: ThreadKind): Promise<string>;
  comments(number: number, kind?: ThreadKind): Promise<string[]>;
  /** Pull request or issue comments with who wrote them and when. */
  issueComments(number: number, kind?: ThreadKind): Promise<IssueComment[]>;
  /** Whether the person has write, maintain, or admin access to the repository. */
  canWrite(login: string): Promise<boolean>;
  commitDate(sha: string): Promise<string | undefined>;
  changedFiles(number: number): Promise<string[]>;
  reviews(number: number): Promise<string[]>;
  /** Submitted reviews with who wrote them, their state, and the commit they reviewed. */
  submittedReviews(number: number): Promise<SubmittedReview[]>;
  reviewComments(number: number): Promise<ReviewThreadComment[]>;
  updateBody(number: number, body: string): Promise<void>;
  /**
   * Tags the commit and publishes a release with the notes; returns its URL. A tag that already
   * has a release is left as it is and its URL returned. Without it, tolva cannot release.
   */
  createRelease?(release: ReleaseInput): Promise<string>;
  /**
   * Where pushes go, with the same credential as the API writes, so the forge's identity is the
   * pusher. Without it, pushes go to the origin remote with git's own credential.
   */
  pushTarget?(): Promise<PushTarget>;
  /**
   * What changed since the last look, read with conditional requests; present where the forge can
   * answer cheaply. Without it the daemon relies on its periodic sweep alone.
   */
  changes?: ChangeFeed['changes'];
  /**
   * The API rate limit the credential had left at the forge's last answer, shared by every forge
   * opened with the same credential; undefined before the first answer or where the forge has none.
   */
  quota?(): ForgeQuota | undefined;
}

/** The forge methods that change something; only the host's writer holds them. */
export type ForgeWriteMethod =
  | 'createPullRequest'
  | 'setStatus'
  | 'setCheckRun'
  | 'upsertComment'
  | 'updateBranch'
  | 'merge'
  | 'closePullRequest'
  | 'addLabels'
  | 'removeLabel'
  | 'ensureLabels'
  | 'createIssue'
  | 'updateIssue'
  | 'createReview'
  | 'comment'
  | 'updateBody'
  | 'createRelease'
  | 'pushTarget';

/** The forge as a command or a reviewer sees it: reads only, so a direct write fails to type-check. */
export type ForgeView = Omit<Forge, ForgeWriteMethod>;
