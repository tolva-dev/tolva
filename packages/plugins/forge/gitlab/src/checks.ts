import type { Gate, GateState } from '@tolva/forge';
import type { Request } from './client.ts';

interface StatusResponse {
  name: string;
  status: string;
  target_url: string | null;
  description: string | null;
  allow_failure?: boolean;
  created_at?: string | null;
  finished_at?: string | null;
}

/**
 * Commit statuses on a head as gates: every job of its CI pipelines and every external status. The
 * pipeline's own status is not one, since GitLab folds external statuses, tolva's among them, into it.
 */
export async function checksFor(request: Request, sha: string): Promise<Gate[]> {
  const path = `/repository/commits/${sha}/statuses?per_page=100`;
  return (await request<StatusResponse[]>('GET', path)).map(statusGate);
}

/** Posts a commit status; posting the state a status already has is not an error. */
export async function setStatus(
  request: Request,
  sha: string,
  name: string,
  state: GateState,
  description: string,
): Promise<void> {
  const body = { name, state: statusState(state), description: description.slice(0, 255) };
  await request('POST', `/statuses/${sha}`, body).catch((error: unknown) => {
    if (!String(error).includes('Cannot transition status')) throw error;
  });
}

/** A commit status takes pending, running, success, failed, or canceled; a passing gate succeeds. */
export function statusState(state: GateState): 'pending' | 'success' | 'failed' {
  if (state === 'pending') return 'pending';
  return state === 'failure' ? 'failed' : 'success';
}

/** GitLab's job and pipeline statuses, normalized; a failure allowed to fail is neutral. */
export function conclusionOf(status: string, allowFailure = false): GateState {
  if (status === 'success') return 'success';
  if (status === 'skipped' || status === 'manual') return 'skipped';
  if (status === 'failed' || status === 'canceled') return allowFailure ? 'neutral' : 'failure';
  return 'pending';
}

function statusGate(status: StatusResponse): Gate {
  const at = status.finished_at ?? status.created_at;
  return {
    name: status.name,
    conclusion: conclusionOf(status.status, status.allow_failure),
    ...(status.target_url && { url: status.target_url }),
    ...(status.description && { description: status.description }),
    ...(at && { at }),
  };
}
