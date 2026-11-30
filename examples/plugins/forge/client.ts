// The rest of the `Forge` interface, typechecked in full: a real forge maps each call to its API and
// returns the normalized values (mergeability, gates, issues) stages read.
import type { Forge } from '@tolva/plugin';

type Implemented = 'repo' | 'name' | 'web' | 'limits' | 'defaultBranch';
type Optional = 'identity' | 'setCheckRun' | 'api' | 'ensureLabels' | 'pushTarget' | 'changes';

const notYet = (method: string) => () =>
  Promise.reject(new Error(`example-forge does not implement ${method} yet`));

export const unsupported: Omit<Forge, Implemented | Optional> = {
  findOpenPullRequest: notYet('findOpenPullRequest'),
  createPullRequest: notYet('createPullRequest'),
  pullRequest: notYet('pullRequest'),
  checks: notYet('checks'),
  setStatus: notYet('setStatus'),
  upsertComment: notYet('upsertComment'),
  updateBranch: notYet('updateBranch'),
  merge: notYet('merge'),
  addLabels: notYet('addLabels'),
  removeLabel: notYet('removeLabel'),
  createIssue: notYet('createIssue'),
  updateIssue: notYet('updateIssue'),
  issue: notYet('issue'),
  openIssues: notYet('openIssues'),
  labeledIssues: notYet('labeledIssues'),
  findIssue: notYet('findIssue'),
  createReview: notYet('createReview'),
  compare: notYet('compare'),
  resolveRef: notYet('resolveRef'),
  latestRelease: notYet('latestRelease'),
  hold: notYet('hold'),
  openPullRequests: notYet('openPullRequests'),
  closedPullRequests: notYet('closedPullRequests'),
  comment: notYet('comment'),
  comments: notYet('comments'),
  issueComments: notYet('issueComments'),
  canWrite: notYet('canWrite'),
  commitDate: notYet('commitDate'),
  changedFiles: notYet('changedFiles'),
  reviews: notYet('reviews'),
  submittedReviews: notYet('submittedReviews'),
  reviewComments: notYet('reviewComments'),
  updateBody: notYet('updateBody'),
};
