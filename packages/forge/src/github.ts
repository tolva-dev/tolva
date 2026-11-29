import { checksFor, type Check } from './checks.ts';
import { artifactFor } from './artifacts.ts';
import { client, downloader, type GitHubOptions } from './client.ts';
import {
  createIssue,
  findIssue,
  issuesLabeled,
  removeLabel,
  updateIssue,
  type Issue,
  type IssueChanges,
  type IssueInput,
} from './issues.ts';
import { addLabels, mergePull, updateBranch, type MergeResult } from './landing.ts';
import { canWrite, commitDate, issueComments, type IssueComment } from './people.ts';
import { createReview, type ReviewInput } from './reviews.ts';
import type { Identity } from './identity.ts';
import { resolvedCommentIds } from './threads.ts';
import type { RepoRef } from './remote.ts';

export type { Fetch, GitHubOptions, Token } from './client.ts';
export type { MergeResult } from './landing.ts';
export type { Issue, IssueChanges, IssueInput, IssueState } from './issues.ts';
export type { IssueComment } from './people.ts';
export type { ReviewComment, ReviewInput } from './reviews.ts';

export const holdLabel = 'tolva:hold';

export interface PullRequestInput {
  head: string;
  base: string;
  title: string;
  body: string;
}

export interface PullRequest {
  number: number;
  url: string;
}

export interface PullRequestDetails extends PullRequest {
  title: string;
  body: string;
  author: string;
  headSha: string;
  headRef: string;
  headRepo: string;
  baseRef: string;
  /** The base branch's head commit when GitHub last computed the pull request. */
  baseSha: string;
  draft: boolean;
  labels: string[];
  mergeable: boolean | null;
  mergeableState: string;
}

export type CommitState = 'pending' | 'success' | 'failure' | 'error';

export interface Forge {
  repo: RepoRef;
  /** Who the forge acts as, when it was resolved from the owner's configuration. */
  identity?: Identity;
  defaultBranch(): Promise<string>;
  findOpenPullRequest(head: string): Promise<PullRequest | undefined>;
  createPullRequest(input: PullRequestInput): Promise<PullRequest>;
  pullRequest(number: number): Promise<PullRequestDetails>;
  checks(sha: string): Promise<Check[]>;
  setStatus(sha: string, context: string, state: CommitState, description: string): Promise<void>;
  upsertComment(number: number, marker: string, body: string): Promise<string>;
  artifact(sha: string, name: string): Promise<Map<string, string> | undefined>;
  updateBranch(number: number, expectedHead: string): Promise<void>;
  merge(number: number, sha: string, title: string): Promise<MergeResult>;
  addLabels(number: number, labels: string[]): Promise<void>;
  removeLabel(number: number, label: string): Promise<void>;
  createIssue(input: IssueInput): Promise<Issue>;
  updateIssue(number: number, changes: IssueChanges): Promise<Issue>;
  /** Open issues carrying the label. */
  openIssues(label: string): Promise<Issue[]>;
  /** The issue carrying the label whose body contains the marker, preferring an open one. */
  findIssue(marker: string, label: string): Promise<Issue | undefined>;
  createReview(number: number, input: ReviewInput): Promise<string>;
  compare(slug: string, base: string, head: string): Promise<CompareFile[]>;
  resolveRef(slug: string, ref: string): Promise<string | undefined>;
  latestRelease(slug: string): Promise<string | undefined>;
  /** The open issue or pull request labeled `tolva:hold`, the owner's stop switch, if any. */
  hold(): Promise<number | undefined>;
  openPullRequests(): Promise<
    { number: number; headSha: string; headRef: string; draft: boolean }[]
  >;
  closedPullRequests(): Promise<
    { number: number; headRef: string; body: string; merged: boolean; closedAt: string }[]
  >;
  comment(number: number, body: string): Promise<string>;
  comments(number: number): Promise<string[]>;
  /** Pull request comments with who wrote them and when. */
  issueComments(number: number): Promise<IssueComment[]>;
  /** Whether the person has write, maintain, or admin access to the repository. */
  canWrite(login: string): Promise<boolean>;
  commitDate(sha: string): Promise<string | undefined>;
  changedFiles(number: number): Promise<string[]>;
  reviews(number: number): Promise<string[]>;
  reviewComments(number: number): Promise<ReviewThreadComment[]>;
  updateBody(number: number, body: string): Promise<void>;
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

export interface CompareFile {
  filename: string;
  patch?: string;
}

interface PullResponse {
  number: number;
  html_url: string;
  title: string;
  body: string | null;
  user: { login: string };
  head: { sha: string; ref: string; repo: { full_name: string } | null };
  base: { ref: string; sha?: string };
  draft: boolean;
  labels: { name: string }[];
  mergeable: boolean | null;
  mergeable_state: string;
  merged_at?: string | null;
  closed_at?: string | null;
}

export function githubForge(options: GitHubOptions): Forge {
  const request = client(options);
  const download = downloader(options);
  const { repo } = options;
  const toPullRequest = (pull: { number: number; html_url: string }) => ({
    number: pull.number,
    url: pull.html_url,
  });
  return {
    repo,
    ...(options.identity && { identity: options.identity }),
    defaultBranch: async () =>
      (await request<{ default_branch: string }>('GET', '')).default_branch,
    findOpenPullRequest: async (head) => {
      const pulls = await request<PullResponse[]>(
        'GET',
        `/pulls?state=open&head=${repo.owner}:${head}`,
      );
      return pulls[0] && toPullRequest(pulls[0]);
    },
    createPullRequest: async (input) => toPullRequest(await request('POST', '/pulls', input)),
    pullRequest: async (number) =>
      toDetails(await request<PullResponse>('GET', `/pulls/${number}`)),
    checks: (sha) => checksFor(request, sha),
    artifact: (sha, name) => artifactFor(request, download, sha, name),
    updateBranch: (number, expectedHead) => updateBranch(request, number, expectedHead),
    merge: (number, sha, title) => mergePull(request, number, sha, title),
    addLabels: (number, labels) => addLabels(request, number, labels),
    removeLabel: (number, label) => removeLabel(request, number, label),
    createIssue: (input) => createIssue(request, input),
    updateIssue: (number, changes) => updateIssue(request, number, changes),
    openIssues: (label) => issuesLabeled(request, label, 'open'),
    findIssue: (marker, label) => findIssue(request, marker, label),
    createReview: (number, input) => createReview(request, number, input),
    comment: async (number, body) =>
      (await request<{ html_url: string }>('POST', `/issues/${number}/comments`, { body }))
        .html_url,
    reviews: async (number) =>
      (
        await request<{ body: string | null }[]>('GET', `/pulls/${number}/reviews?per_page=100`)
      ).map((r) => r.body ?? ''),
    reviewComments: async (number) => {
      const [comments, resolved] = await Promise.all([
        request<
          {
            id: number;
            user: { login: string } | null;
            path: string;
            line: number | null;
            original_commit_id: string;
            body: string;
          }[]
        >('GET', `/pulls/${number}/comments?per_page=100`),
        resolvedCommentIds(options, number),
      ]);
      return comments.map((c) => ({
        author: c.user?.login ?? '',
        path: c.path,
        line: c.line,
        commitId: c.original_commit_id,
        body: c.body,
        resolved: resolved.has(c.id),
      }));
    },
    changedFiles: async (number) =>
      (await request<{ filename: string }[]>('GET', `/pulls/${number}/files?per_page=100`)).map(
        (f) => f.filename,
      ),
    comments: async (number) =>
      (await request<{ body: string }[]>('GET', `/issues/${number}/comments?per_page=100`)).map(
        (c) => c.body,
      ),
    issueComments: (number) => issueComments(request, number),
    canWrite: (login) => canWrite(request, login),
    commitDate: (sha) => commitDate(request, sha),
    updateBody: async (number, body) => {
      await request('PATCH', `/pulls/${number}`, { body });
    },
    hold: async () =>
      (
        await request<{ number: number }[]>(
          'GET',
          `/issues?state=open&labels=${encodeURIComponent(holdLabel)}&per_page=1`,
        )
      )[0]?.number,
    openPullRequests: async () =>
      (await request<PullResponse[]>('GET', '/pulls?state=open&per_page=100')).map((pull) => ({
        number: pull.number,
        headSha: pull.head.sha,
        headRef: pull.head.ref,
        draft: pull.draft,
      })),
    closedPullRequests: async () =>
      (
        await request<PullResponse[]>(
          'GET',
          '/pulls?state=closed&sort=updated&direction=desc&per_page=100',
        )
      ).map((pull) => ({
        number: pull.number,
        headRef: pull.head.ref,
        body: pull.body ?? '',
        merged: Boolean(pull.merged_at),
        closedAt: pull.closed_at ?? '',
      })),
    resolveRef: async (slug, ref) => {
      const [owner = '', name = ''] = slug.split('/');
      const other = client({ ...options, repo: { owner, name } });
      return (
        await other<{ sha?: string }>('GET', `/commits/${encodeURIComponent(ref)}`).catch(() => ({
          sha: undefined,
        }))
      ).sha;
    },
    latestRelease: async (slug) => {
      const [owner = '', name = ''] = slug.split('/');
      const other = client({ ...options, repo: { owner, name } });
      return (
        await other<{ tag_name?: string }>('GET', '/releases/latest').catch(() => ({
          tag_name: undefined,
        }))
      ).tag_name;
    },
    compare: async (slug, base, head) => {
      const [owner = '', name = ''] = slug.split('/');
      const other = client({ ...options, repo: { owner, name } });
      return (
        (await other<{ files?: CompareFile[] }>('GET', `/compare/${base}...${head}`)).files ?? []
      );
    },
    setStatus: async (sha, context, state, description) => {
      await request('POST', `/statuses/${sha}`, {
        context,
        state,
        description: description.slice(0, 140),
      });
    },
    upsertComment: async (number, marker, body) => {
      const comments = await request<{ id: number; body: string; html_url: string }[]>(
        'GET',
        `/issues/${number}/comments?per_page=100`,
      );
      const existing = comments.find((comment) => comment.body.includes(marker));
      const content = `${marker}\n${body}`;
      const saved = existing
        ? await request<{ html_url: string }>('PATCH', `/issues/comments/${existing.id}`, {
            body: content,
          })
        : await request<{ html_url: string }>('POST', `/issues/${number}/comments`, {
            body: content,
          });
      return saved.html_url;
    },
  };
}

function toDetails(pull: PullResponse): PullRequestDetails {
  return {
    number: pull.number,
    url: pull.html_url,
    title: pull.title,
    body: pull.body ?? '',
    author: pull.user.login,
    headSha: pull.head.sha,
    headRef: pull.head.ref,
    headRepo: pull.head.repo?.full_name ?? '',
    baseRef: pull.base.ref,
    baseSha: pull.base.sha ?? '',
    draft: pull.draft,
    labels: pull.labels.map((label) => label.name),
    mergeable: pull.mergeable,
    mergeableState: pull.mergeable_state,
  };
}
