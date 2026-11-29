import type { Request } from './client.ts';

export type IssueState = 'open' | 'closed';

export interface Issue {
  number: number;
  url: string;
  title: string;
  body: string;
  labels: string[];
  state: IssueState;
}

export interface IssueInput {
  title: string;
  body: string;
  labels: string[];
}

export type IssueChanges = Partial<IssueInput & { state: IssueState }>;

export async function createIssue(request: Request, input: IssueInput): Promise<Issue> {
  return toIssue(await request<IssueResponse>('POST', '/issues', input));
}

export async function updateIssue(
  request: Request,
  number: number,
  changes: IssueChanges,
): Promise<Issue> {
  return toIssue(await request<IssueResponse>('PATCH', `/issues/${number}`, changes));
}

/** Issues carrying the label, without pull requests, most recently created first. */
export async function issuesLabeled(
  request: Request,
  label: string,
  state: IssueState | 'all',
): Promise<Issue[]> {
  const issues = await request<IssueResponse[]>(
    'GET',
    `/issues?state=${state}&labels=${encodeURIComponent(label)}&per_page=100`,
  );
  return issues.filter((issue) => !issue.pull_request).map(toIssue);
}

/** The labeled issue whose body contains the marker, preferring an open one. */
export async function findIssue(
  request: Request,
  marker: string,
  label: string,
): Promise<Issue | undefined> {
  const matching = (await issuesLabeled(request, label, 'all')).filter((issue) =>
    issue.body.includes(marker),
  );
  return matching.find((issue) => issue.state === 'open') ?? matching[0];
}

/** Removes the label; a label the issue does not carry is not an error. */
export async function removeLabel(request: Request, number: number, label: string): Promise<void> {
  await request('DELETE', `/issues/${number}/labels/${encodeURIComponent(label)}`).catch(
    (error: unknown) => {
      if (!String(error).includes(' 404 ')) throw error;
    },
  );
}

interface IssueResponse {
  number: number;
  html_url: string;
  title: string;
  body: string | null;
  labels: ({ name: string } | string)[];
  state: IssueState;
  pull_request?: unknown;
}

function toIssue(issue: IssueResponse): Issue {
  return {
    number: issue.number,
    url: issue.html_url,
    title: issue.title,
    body: issue.body ?? '',
    labels: issue.labels.map((label) => (typeof label === 'string' ? label : label.name)),
    state: issue.state,
  };
}
