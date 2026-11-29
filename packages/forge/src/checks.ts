import type { Request } from './client.ts';

export type Conclusion = 'success' | 'failure' | 'pending' | 'neutral' | 'skipped';

export interface Check {
  name: string;
  conclusion: Conclusion;
  url?: string;
  /** The check run's output title, such as why a reviewer skipped the head. */
  title?: string;
  /** A commit status's description, such as "tolva: needs a decision". */
  description?: string;
}

interface CheckRun {
  name: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  output?: { title?: string | null };
}

interface Status {
  context: string;
  state: string;
  target_url: string | null;
  description?: string | null;
}

export async function checksFor(request: Request, sha: string): Promise<Check[]> {
  const [runs, combined] = await Promise.all([
    request<{ check_runs: CheckRun[] }>('GET', `/commits/${sha}/check-runs?per_page=100`),
    request<{ statuses: Status[] }>('GET', `/commits/${sha}/status?per_page=100`),
  ]);
  const fromRuns = runs.check_runs.map((run) => ({
    name: run.name,
    conclusion: runConclusion(run),
    url: run.html_url,
    ...(run.output?.title && { title: run.output.title }),
  }));
  const fromStatuses = combined.statuses.map((status) => ({
    name: status.context,
    conclusion: statusConclusion(status.state),
    ...(status.target_url && { url: status.target_url }),
    ...(status.description && { description: status.description }),
  }));
  return [...fromRuns, ...fromStatuses];
}

function runConclusion(run: CheckRun): Conclusion {
  if (run.status !== 'completed') return 'pending';
  if (run.conclusion === 'success') return 'success';
  if (run.conclusion === 'skipped') return 'skipped';
  if (run.conclusion === 'neutral') return 'neutral';
  return 'failure';
}

function statusConclusion(state: string): Conclusion {
  return state === 'success' ? 'success' : state === 'pending' ? 'pending' : 'failure';
}
