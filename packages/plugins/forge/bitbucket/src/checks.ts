import type { Gate, GateState } from '@tolva/forge';
import type { Request } from './client.ts';
import { paged } from './pages.ts';

type StatusState = 'SUCCESSFUL' | 'FAILED' | 'INPROGRESS' | 'STOPPED';

interface StatusResponse {
  key: string;
  name: string | null;
  state: StatusState;
  url: string | null;
  description: string | null;
  updated_on?: string | null;
}

/** Bitbucket keys a commit status by at most this many characters. */
const keyChars = 40;

/** Commit statuses on a head as gates: one per Pipelines run and one per external status. */
export async function checksFor(request: Request, sha: string): Promise<Gate[]> {
  const path = `/commit/${sha}/statuses?pagelen=100`;
  return (await paged<StatusResponse>(request, path)).map(statusGate);
}

/** Posts the build status keyed by its name, which replaces the one with the same key. */
export async function setStatus(
  request: Request,
  commitUrl: string,
  sha: string,
  name: string,
  state: GateState,
  description: string,
): Promise<void> {
  await request('POST', `/commit/${sha}/statuses/build`, {
    key: name.slice(0, keyChars),
    name,
    state: statusState(state),
    description: description.slice(0, 255),
    url: commitUrl,
  });
}

/** A build status is in progress, successful, or failed; a passing gate succeeds. */
export function statusState(state: GateState): StatusState {
  if (state === 'pending') return 'INPROGRESS';
  return state === 'failure' ? 'FAILED' : 'SUCCESSFUL';
}

/** Bitbucket's build states, normalized; a stopped build did not pass. */
export function conclusionOf(state: string): GateState {
  if (state === 'SUCCESSFUL') return 'success';
  if (state === 'FAILED' || state === 'STOPPED') return 'failure';
  return 'pending';
}

function statusGate(status: StatusResponse): Gate {
  return {
    name: status.name || status.key,
    conclusion: conclusionOf(status.state),
    ...(status.url && { url: status.url }),
    ...(status.description && { description: status.description }),
    ...(status.updated_on && { at: status.updated_on }),
  };
}
