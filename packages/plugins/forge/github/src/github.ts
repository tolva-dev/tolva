import {
  cachingFetch,
  holdLabel,
  retryingFetch,
  sharedEtags,
  slugOf,
  type CompareFile,
  type Forge,
} from '@tolva/forge';
import { changesSince } from './changes.ts';
import { checksFor, statusState } from './checks.ts';
import { conditional } from './conditional.ts';
import { setCheckRun } from './check-runs.ts';
import { client, downloader, tokenOf, type GitHubOptions, type Request } from './client.ts';
import {
  createIssue,
  findIssue,
  issueDetails,
  issuesLabeled,
  removeLabel,
  updateIssue,
} from './issues.ts';
import { addLabels, mergePull, updateBranch } from './landing.ts';
import { ensureLabels } from './labels.ts';
import { createRelease } from './forge-releases.ts';
import { canWrite, commitDate, issueComments } from './people.ts';
import { closedOf, headRepoOf, toDetails, type PullResponse } from './pulls.ts';
import { createReview, submittedReviews } from './reviews.ts';
import { resolvedCommentIds } from './threads.ts';
import { githubSite } from './site.ts';
import { cloneUrl } from './remote.ts';
import { credentialKey, observingFetch, quotaOf, sharedQuotas } from './quota.ts';

export type { Fetch, GitHubOptions, Token } from './client.ts';

export function githubForge(given: GitHubOptions): Forge {
  const { options, quota } = observed(given);
  const request = client(options);
  const download = downloader(options);
  const { repo } = options;
  const toPullRequest = (pull: { number: number; html_url: string }) => ({
    number: pull.number,
    url: pull.html_url,
  });
  return {
    repo,
    ...githubSite(repo),
    ...(options.identity && { identity: options.identity }),
    ...checkRunsOf(request, options),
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
    changes: (cursor) => changesSince(conditional(options), cursor),
    quota,
    api: { forge: 'github', json: (path) => request('GET', path), bytes: download },
    updateBranch: (number, expectedHead) => updateBranch(request, number, expectedHead),
    merge: (number, sha, title) => mergePull(request, number, sha, title),
    closePullRequest: async (number) => {
      await request('PATCH', `/pulls/${number}`, { state: 'closed' });
    },
    addLabels: (number, labels) => addLabels(request, number, labels),
    removeLabel: (number, label) => removeLabel(request, number, label),
    ensureLabels: (labels) => ensureLabels(request, labels),
    createIssue: (input) => createIssue(request, input),
    updateIssue: (number, changes) => updateIssue(request, number, changes),
    issue: (number) => issueDetails(request, number),
    openIssues: (label) => issuesLabeled(request, label, 'open'),
    labeledIssues: (label) => issuesLabeled(request, label, 'all'),
    findIssue: (marker, label) => findIssue(request, marker, label),
    createReview: (number, input) => createReview(request, number, input),
    comment: async (number, body) =>
      (await request<{ html_url: string }>('POST', `/issues/${number}/comments`, { body }))
        .html_url,
    reviews: async (number) =>
      (
        await request<{ body: string | null }[]>('GET', `/pulls/${number}/reviews?per_page=100`)
      ).map((r) => r.body ?? ''),
    submittedReviews: (number) => submittedReviews(request, number),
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
    pushTarget: async () => ({
      url: cloneUrl(slugOf(repo)),
      username: 'x-access-token',
      password: await tokenOf(options.token),
    }),
    updateBody: async (number, body) => {
      await request('PATCH', `/pulls/${number}`, { body });
    },
    createRelease: (release) => createRelease(request, release),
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
        ...headRepoOf(pull),
        draft: pull.draft,
        ...(pull.created_at && { createdAt: pull.created_at }),
      })),
    closedPullRequests: async () =>
      (
        await request<PullResponse[]>(
          'GET',
          '/pulls?state=closed&sort=updated&direction=desc&per_page=100',
        )
      ).map(closedOf),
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
        state: statusState(state),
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

/**
 * The options with a fetch that keeps the quota every answer reports, waits out a short throttle,
 * and asks reads it answered before conditionally; and the quota reader.
 */
function observed(options: GitHubOptions) {
  const { quotas = sharedQuotas, etags = sharedEtags, now = () => new Date() } = options;
  const key = credentialKey(options.identity);
  const watched = observingFetch(options.fetch ?? globalThis.fetch, quotas, key, now);
  const fetch = cachingFetch(retryingFetch(watched), etags, key);
  return { options: { ...options, quotas, now, fetch }, quota: () => quotaOf(quotas, key) };
}

/** Check runs, only for an app identity granted them. */
function checkRunsOf(request: Request, { identity, checkRuns }: GitHubOptions): Partial<Forge> {
  if (!checkRuns || identity?.kind !== 'app') return {};
  return { setCheckRun: (run) => setCheckRun(request, identity.slug, run) };
}
