import type { Issue, IssueChanges, IssueDetails, IssueInput, ThreadKind } from '@tolva/forge';
import type { Request } from './client.ts';
import { labelsOf, withLabels, withoutLabels } from './labels.ts';
import { literal, missing, paged, query } from './pages.ts';
import type { PullRequestResponse } from './pull-requests.ts';
import type { Subjects } from './subjects.ts';

interface IssueResponse {
  id: number;
  title: string;
  content: { raw: string | null } | null;
  state: string;
  links: { html: { href: string } };
}

/** The states Bitbucket's issue tracker counts as still open. */
export const openStates = ['new', 'open', 'submitted', 'on hold'];

/** Issues in Bitbucket's issue tracker, their labels kept in their content (see `labels.ts`). */
export function issues(request: Request, subjects: Subjects) {
  const seen = (issue: IssueResponse) => subjects.seen(toIssue(issue), 'issues');
  const labeled = async (label: string, open: boolean) =>
    (await labeledIssues(request, label, open)).map(seen);
  return {
    createIssue: async ({ title, body, labels }: IssueInput): Promise<Issue> =>
      seen(await request('POST', '/issues', { title, content: { raw: withLabels(body, labels) } })),
    updateIssue: async (number: number, changes: IssueChanges): Promise<Issue> =>
      seen(await request('PUT', `/issues/${number}`, await fieldsOf(request, number, changes))),
    issue: async (number: number, named?: ThreadKind): Promise<IssueDetails> => {
      const kind = await subjects.kindOf(number, named);
      if (kind === 'issues')
        return { ...toIssue(await request('GET', `/issues/${number}`)), pull: false };
      const pr = await request<PullRequestResponse>('GET', `/pullrequests/${number}`);
      return { ...pullAsIssue(pr), pull: true };
    },
    openIssues: (label: string) => labeled(label, true),
    labeledIssues: (label: string) => labeled(label, false),
    findIssue: async (marker: string, label: string) => {
      const matching = (await labeled(label, false)).filter((each) => each.body.includes(marker));
      return matching.find((each) => each.state === 'open') ?? matching[0];
    },
  };
}

/** Issues carrying the label, newest first; none where the repository has no issue tracker. */
async function labeledIssues(request: Request, label: string, open: boolean) {
  const states = openStates.map((state) => `state=${literal(state)}`).join(' OR ');
  const filter = `content.raw ~ ${literal(label)}${open ? ` AND (${states})` : ''}`;
  const path = `/issues?${query(filter)}&sort=-created_on&pagelen=50`;
  const found = await paged<IssueResponse>(request, path).catch((error: unknown) => {
    if (missing(error)) return [];
    throw error;
  });
  return found.filter((issue) => labelsOf(issue.content?.raw).includes(label));
}

/** The fields to send; changing the body or the labels alone keeps the other as it is. */
async function fieldsOf(request: Request, number: number, changes: IssueChanges) {
  const { title, body, labels, state } = changes;
  const touched = body !== undefined || labels !== undefined;
  const current = touched
    ? (await request<IssueResponse>('GET', `/issues/${number}`)).content?.raw
    : undefined;
  const raw = withLabels(body ?? withoutLabels(current), labels ?? labelsOf(current));
  return {
    ...(title !== undefined && { title }),
    ...(touched && { content: { raw } }),
    ...(state !== undefined && { state: state === 'closed' ? 'resolved' : 'open' }),
  };
}

function toIssue(issue: IssueResponse): Issue {
  return {
    number: issue.id,
    url: issue.links.html.href,
    title: issue.title,
    body: withoutLabels(issue.content?.raw),
    labels: labelsOf(issue.content?.raw),
    state: openStates.includes(issue.state) ? 'open' : 'closed',
  };
}

function pullAsIssue(pr: PullRequestResponse): Issue {
  return {
    number: pr.id,
    url: pr.links.html.href,
    title: pr.title,
    body: withoutLabels(pr.description),
    labels: labelsOf(pr.description),
    state: pr.state === 'OPEN' ? 'open' : 'closed',
  };
}
