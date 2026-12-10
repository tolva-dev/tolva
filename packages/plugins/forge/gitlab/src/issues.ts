import type {
  Issue,
  IssueChanges,
  IssueDetails,
  IssueInput,
  IssueState,
  ThreadKind,
} from '@tolva/forge';
import type { Request } from './client.ts';
import type { Subjects } from './subjects.ts';

interface IssueResponse {
  iid: number;
  web_url: string;
  title: string;
  description: string | null;
  labels: string[];
  state: string;
}

/** Issues, and the issue or merge request a shared number names. */
export function issues(request: Request, subjects: Subjects) {
  const seen = (issue: IssueResponse) => {
    subjects.remember(issue.iid, 'issues');
    return toIssue(issue);
  };
  const labeled = async (label: string, state: 'opened' | 'all') => {
    const query = `state=${state}&labels=${encodeURIComponent(label)}&order_by=created_at&sort=desc`;
    const found = await request<IssueResponse[]>('GET', `/issues?${query}&per_page=100`);
    return found.map(seen);
  };
  return {
    createIssue: async (input: IssueInput): Promise<Issue> =>
      seen(await request('POST', '/issues', fieldsOf(input))),
    updateIssue: async (number: number, changes: IssueChanges): Promise<Issue> =>
      seen(await request('PUT', `/issues/${number}`, fieldsOf(changes))),
    issue: async (number: number, named?: ThreadKind): Promise<IssueDetails> => {
      const kind = await subjects.kindOf(number, named);
      const found = await request<IssueResponse>('GET', `/${kind}/${number}`);
      return { ...toIssue(found), pull: kind === 'merge_requests' };
    },
    openIssues: (label: string) => labeled(label, 'opened'),
    labeledIssues: (label: string) => labeled(label, 'all'),
    findIssue: async (marker: string, label: string) => {
      const matching = (await labeled(label, 'all')).filter((each) => each.body.includes(marker));
      return matching.find((each) => each.state === 'open') ?? matching[0];
    },
  };
}

/** The open issue, else the open merge request, carrying the label. */
export async function labeledOpen(request: Request, label: string): Promise<number | undefined> {
  const query = `?state=opened&labels=${encodeURIComponent(label)}&per_page=1`;
  const [issue] = await request<{ iid: number }[]>('GET', `/issues${query}`);
  if (issue) return issue.iid;
  return (await request<{ iid: number }[]>('GET', `/merge_requests${query}`))[0]?.iid;
}

function fieldsOf(changes: IssueChanges): Record<string, string> {
  const { title, body, labels, state } = changes;
  return {
    ...(title !== undefined && { title }),
    ...(body !== undefined && { description: body }),
    ...(labels !== undefined && { labels: labels.join(',') }),
    ...(state !== undefined && { state_event: state === 'closed' ? 'close' : 'reopen' }),
  };
}

function toIssue(issue: IssueResponse): Issue {
  return {
    number: issue.iid,
    url: issue.web_url,
    title: issue.title,
    body: issue.description ?? '',
    labels: issue.labels,
    state: stateOf(issue.state),
  };
}

function stateOf(state: string): IssueState {
  return state === 'opened' ? 'open' : 'closed';
}
