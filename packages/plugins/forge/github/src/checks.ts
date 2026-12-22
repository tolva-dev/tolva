import type { Gate, GateState } from '@tolva/forge';
import type { Request } from './client.ts';

interface CheckRun {
  name: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  output?: { title?: string | null };
  started_at?: string | null;
  completed_at?: string | null;
}

interface Status {
  context: string;
  state: string;
  target_url: string | null;
  description?: string | null;
  updated_at?: string;
}

/** Check runs and commit statuses on a head, both as gates. */
export async function checksFor(request: Request, sha: string): Promise<Gate[]> {
  const [runs, combined] = await Promise.all([
    request<{ check_runs: CheckRun[] }>('GET', `/commits/${sha}/check-runs?per_page=100`),
    request<{ statuses: Status[] }>('GET', `/commits/${sha}/status?per_page=100`),
  ]);
  const fromRuns = runs.check_runs.map((run) => ({
    name: run.name,
    conclusion: runConclusion(run),
    url: run.html_url,
    ...(run.output?.title && { title: run.output.title }),
    ...atOf(run.completed_at ?? run.started_at),
  }));
  const fromStatuses = combined.statuses.map((status) => ({
    name: status.context,
    conclusion: statusConclusion(status.state),
    ...(status.target_url && { url: status.target_url }),
    ...(status.description && { description: status.description }),
    ...atOf(status.updated_at),
  }));
  return [...fromRuns, ...fromStatuses];
}

/** A commit status takes pending, success, failure, or error; a passing gate is a success. */
export function statusState(state: GateState): 'pending' | 'success' | 'failure' {
  return state === 'pending' || state === 'failure' ? state : 'success';
}

function runConclusion(run: CheckRun): GateState {
  if (run.status !== 'completed') return 'pending';
  if (run.conclusion === 'success') return 'success';
  if (run.conclusion === 'skipped') return 'skipped';
  if (run.conclusion === 'neutral') return 'neutral';
  return 'failure';
}

function statusConclusion(state: string): GateState {
  return state === 'success' ? 'success' : state === 'pending' ? 'pending' : 'failure';
}

function atOf(time: string | null | undefined): { at?: string } {
  return time ? { at: time } : {};
}
