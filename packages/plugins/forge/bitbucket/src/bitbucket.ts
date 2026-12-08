import { holdLabel, slugOf, tokenOf, type Forge } from '@tolva/forge';
import { changeFeed } from './changes.ts';
import { checksFor, setStatus } from './checks.ts';
import { apiClient, client, downloader, type BitbucketOptions } from './client.ts';
import { comments } from './comments.ts';
import { commits as commitsOf } from './commits.ts';
import { conditional } from './conditional.ts';
import { issues, openStates } from './issues.ts';
import { mergePull, updateBranch } from './landing.ts';
import { canWrite, commitDate } from './people.ts';
import * as pulls from './pulls.ts';
import { quotaKept } from './quota.ts';
import { createTag, repositories } from './repositories.ts';
import { createReview, inlineComments, participantReviews } from './reviews.ts';
import { bitbucketSite, repositoryUrl } from './site.ts';
import { subjects as subjectsOf } from './subjects.ts';
import { labeledOpen, labelEdits, updateDescription } from './tags.ts';

/** One Bitbucket Cloud repository as a forge; labels live in descriptions, as Bitbucket has none. */
export function bitbucketForge(given: BitbucketOptions): Forge {
  const { options, quota } = quotaKept(given);
  const { repo } = options;
  const [request, slug, web] = [client(options), slugOf(repo), repositoryUrl(repo)];
  const [subjects, commits] = [subjectsOf(request), commitsOf(request)];
  const pullsSeen = <T extends { number: number } | undefined>(value: T) =>
    subjects.seen(value, 'pullrequests');
  const said = comments(request, subjects, web);
  return {
    repo,
    ...bitbucketSite(repo),
    ...(options.identity && { identity: options.identity }),
    ...said,
    ...issues(request, subjects),
    ...labelEdits(request, subjects),
    ...repositories(options),
    defaultBranch: async () =>
      (await request<{ mainbranch: { name: string } }>('GET', '')).mainbranch.name,
    findOpenPullRequest: async (head) => pullsSeen(await pulls.findOpen(request, head)),
    createPullRequest: async (input) => pullsSeen(await pulls.createPullRequest(request, input)),
    pullRequest: async (number) => pullsSeen(await pulls.details(request, commits, number)),
    openPullRequests: async () => (await pulls.openPulls(request, commits, slug)).map(pullsSeen),
    closedPullRequests: () => pulls.closedPulls(request, commits, slug),
    checks: (sha) => checksFor(request, sha),
    setStatus: (sha, name, state, description) =>
      setStatus(request, `${web}/commits/${sha}`, sha, name, state, description),
    changes: changeFeed(conditional(options)),
    quota,
    api: { forge: 'bitbucket', json: (path) => request('GET', path), bytes: downloader(options) },
    updateBranch: (number, expectedHead) => updateBranch(request, commits, number, expectedHead),
    merge: (number, sha, title) => mergePull(request, commits, number, sha, title),
    closePullRequest: async (number) => {
      await request('POST', `/pullrequests/${number}/decline`);
    },
    updateBody: (number, body) => updateDescription(request, number, body),
    changedFiles: (number) => pulls.changedFiles(request, number),
    createReview: (number, input) =>
      createReview(request, number, input, `${web}/pull-requests/${number}`),
    reviews: (number) => said.comments(number, 'pull'),
    submittedReviews: (number) => participantReviews(request, number),
    reviewComments: (number) => inlineComments(request, number),
    canWrite: (login) => canWrite(apiClient(options), slug, login),
    commitDate: (sha) => commitDate(request, sha),
    hold: () => labeledOpen(request, holdLabel, openStates),
    createRelease: (release) => createTag(request, release, web),
    pushTarget: async () => ({
      url: `${web}.git`,
      username: pushUser(options.username),
      password: await tokenOf(options.token),
    }),
  };
}

/**
 * Git's user name for the token: `x-token-auth` for an access token, the API token's own name for
 * an Atlassian API token (whose API user is an email address), else the app password's user.
 */
export function pushUser(username: string | undefined): string {
  if (!username) return 'x-token-auth';
  return username.includes('@') ? 'x-bitbucket-api-token-auth' : username;
}
