import {
  cachingFetch,
  holdLabel,
  retryingFetch,
  sharedEtags,
  slugOf,
  tokenOf,
  type Forge,
} from '@tolva/forge';
import { changesSince } from './changes.ts';
import { checksFor, setStatus } from './checks.ts';
import { client, downloader, gitlabCom, instanceClient, type GitLabOptions } from './client.ts';
import { conditional } from './conditional.ts';
import { issues, labeledOpen } from './issues.ts';
import { labels } from './labels.ts';
import { mergeRequest, updateBranch } from './landing.ts';
import { notes } from './notes.ts';
import { canWrite, commitDate } from './people.ts';
import { createRelease, projects } from './projects.ts';
import {
  changedFiles,
  closedMergeRequests,
  createMergeRequest,
  details,
  findOpen,
  openMergeRequests,
} from './pulls.ts';
import { credentialKey, quotaFetch, sharedQuotas } from './quota.ts';
import { approvals, createReview, diffNotes } from './reviews.ts';
import { gitlabSite, projectUrl } from './site.ts';
import { subjects as subjectsOf } from './subjects.ts';

/** One GitLab project as a forge: merge requests are its pull requests, notes its comments. */
export function gitlabForge(given: GitLabOptions): Forge {
  const { options, quota } = observed(given);
  const { repo, baseUrl = gitlabCom } = options;
  const [request, instance, slug, web] = [
    client(options),
    instanceClient(options),
    slugOf(repo),
    projectUrl(baseUrl, repo),
  ];
  const subjects = subjectsOf(request);
  const mergeRequests = remembering(subjects);
  const noted = notes(request, subjects, web);
  return {
    repo,
    ...gitlabSite(baseUrl, repo),
    ...(options.identity && { identity: options.identity }),
    ...noted,
    ...issues(request, subjects),
    ...labels(request, subjects),
    ...projects(options),
    defaultBranch: async () =>
      (await request<{ default_branch: string }>('GET', '')).default_branch,
    findOpenPullRequest: async (head) => mergeRequests(await findOpen(request, head)),
    createPullRequest: async (input) => mergeRequests(await createMergeRequest(request, input)),
    pullRequest: async (number) => mergeRequests(await details(request, instance, slug, number)),
    openPullRequests: async () => (await openMergeRequests(request, slug)).map(mergeRequests),
    closedPullRequests: () => closedMergeRequests(request, slug),
    checks: (sha) => checksFor(request, sha),
    setStatus: (sha, name, state, description) => setStatus(request, sha, name, state, description),
    changes: (cursor) => changesSince(conditional(options), cursor),
    quota,
    api: { forge: 'gitlab', json: (path) => request('GET', path), bytes: downloader(options) },
    updateBranch: (number, expectedHead) => updateBranch(request, number, expectedHead),
    merge: (number, sha, title) => mergeRequest(request, number, sha, title),
    closePullRequest: async (number) => {
      await request('PUT', `/merge_requests/${number}`, { state_event: 'close' });
    },
    updateBody: async (number, body) => {
      await request('PUT', `/merge_requests/${number}`, { description: body });
    },
    changedFiles: (number) => changedFiles(request, number),
    createReview: (number, input) =>
      createReview(request, number, input, (id) => `${web}/-/merge_requests/${number}#note_${id}`),
    reviews: (number) => noted.comments(number, 'pull'),
    submittedReviews: (number) => approvals(request, number),
    reviewComments: (number) => diffNotes(request, number),
    canWrite: (login) => canWrite(request, instance, login),
    commitDate: (sha) => commitDate(request, sha),
    hold: () => labeledOpen(request, holdLabel),
    createRelease: (release) => createRelease(request, release, `${web}/-/releases`),
    pushTarget: async () => ({
      url: `${web}.git`,
      username: 'oauth2',
      password: await tokenOf(options.token),
      skipCiOptions: ['ci.skip'],
    }),
  };
}

/**
 * The options with a fetch that keeps the quota every answer reports, waits out a short throttle,
 * and asks reads it answered before conditionally; and the quota reader.
 */
function observed(options: GitLabOptions) {
  const { quotas = sharedQuotas, etags = sharedEtags, now = () => new Date() } = options;
  const key = credentialKey(options.baseUrl ?? gitlabCom, options.identity);
  const watched = quotaFetch(options.fetch ?? globalThis.fetch, quotas, key, now);
  const fetch = cachingFetch(retryingFetch(watched), etags, key);
  return { options: { ...options, quotas, now, fetch }, quota: () => quotas.get(key) };
}

/** Records that a number names a merge request, and passes the value on. */
function remembering(subjects: ReturnType<typeof subjectsOf>) {
  return <T extends { number: number } | undefined>(value: T): T => {
    if (value) subjects.remember(value.number, 'merge_requests');
    return value;
  };
}
