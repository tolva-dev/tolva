import {
  baseChanges as branchChanges,
  commentTriggers,
  type BaseState,
  type CommentsState,
  type Conditional,
  type SeenComment,
} from '@tolva/forge';
import { missing, query } from './pages.ts';
import { iso } from './pull-requests.ts';

interface Listing<T> {
  values: T[];
}

interface Activity {
  pull_request?: { id: number };
  comment?: { content: { raw: string | null }; created_on: string; deleted?: boolean };
}

interface IssueComment {
  issue?: { id: number };
  content: { raw: string | null };
  created_on: string;
}

/** Comments written since last time: on pull requests from their activity, on issues per issue. */
export async function commentChanges(read: Conditional, state: CommentsState) {
  const response = await read<Listing<Activity>>('/pullrequests/activity?pagelen=50', state.etag);
  const onPulls = response.changed ? response.body.values.flatMap(pullComment) : [];
  const onIssues = await issueComments(read, state.since);
  const etag = response.changed ? response.etag : state.etag;
  return commentTriggers(state, [...onPulls, ...onIssues], etag);
}

/** The default branch's head through the repository's branches API. */
export function baseChanges(read: Conditional, state: BaseState | undefined) {
  return branchChanges(read, state, {
    defaultBranch: async (reader) => {
      const repository = await reader<{ mainbranch: { name: string } }>('', undefined);
      if (!repository.changed) throw new Error('Bitbucket returned no repository');
      return repository.body.mainbranch.name;
    },
    path: (branch) => `/refs/branches/${encodeURIComponent(branch)}`,
    sha: (body) => (body as { target: { hash: string } }).target.hash,
  });
}

function pullComment({ pull_request: pull, comment }: Activity): SeenComment[] {
  if (!pull || !comment?.content.raw || comment.deleted) return [];
  return [{ number: pull.id, body: comment.content.raw, at: iso(comment.created_on) }];
}

/** Comments on the issues updated since the day before `since`; none without an issue tracker. */
async function issueComments(read: Conditional, since: string): Promise<SeenComment[]> {
  const filter = query(`updated_on > ${dayBefore(since)}`);
  const issues = await read<Listing<{ id: number }>>(
    `/issues?${filter}&pagelen=50`,
    undefined,
  ).catch((error: unknown) =>
    missing(error) ? { changed: false as const } : Promise.reject(error),
  );
  if (!issues.changed) return [];
  const found = await Promise.all(issues.body.values.map((issue) => commentsOn(read, issue.id)));
  return found.flat();
}

async function commentsOn(read: Conditional, number: number): Promise<SeenComment[]> {
  const response = await read<Listing<IssueComment>>(
    `/issues/${number}/comments?pagelen=100`,
    undefined,
  );
  if (!response.changed) return [];
  return response.body.values.flatMap(({ content, created_on: at }) =>
    content.raw ? [{ number, body: content.raw, at: iso(at) }] : [],
  );
}

/** A date a day before `since`, so a comparison by date keeps the whole of `since`. */
function dayBefore(since: string): string {
  return new Date(Date.parse(since) - 86_400_000).toISOString().slice(0, 10);
}
