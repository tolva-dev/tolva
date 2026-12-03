import { createServer, type Server } from 'node:http';

export interface HealthState {
  startedAt: string;
  passes: number;
  lastPassAt: string | undefined;
  errors: number;
  stopping: boolean;
}

export function healthState(now = new Date()): HealthState {
  return {
    startedAt: now.toISOString(),
    passes: 0,
    lastPassAt: undefined,
    errors: 0,
    stopping: false,
  };
}

/**
 * Serves the daemon's state on 127.0.0.1: `/health`, 503 once no pass has finished for three
 * intervals, and `/status`, the full status the daemon writes to its status file.
 */
export async function startHealth(
  port: number,
  state: HealthState,
  intervalMs: number,
  status?: () => unknown,
): Promise<Server> {
  const server = createServer((request, response) => {
    if (request.url === '/status' && status) {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(status()));
      return;
    }
    if (request.url !== '/health') {
      response.writeHead(404).end();
      return;
    }
    const healthy = !stalled(state, intervalMs, Date.now());
    response.writeHead(healthy ? 200 : 503, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ status: healthy ? 'ok' : 'stalled', ...state }));
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  return server;
}

function stalled(state: HealthState, intervalMs: number, now: number): boolean {
  const last = Date.parse(state.lastPassAt ?? state.startedAt);
  return now - last > 3 * intervalMs + 60_000;
}
