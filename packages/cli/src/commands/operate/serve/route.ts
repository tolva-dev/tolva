import type { IncomingMessage, ServerResponse } from 'node:http';
import { exitCodes, type CommandContext } from '../../../runtime/cli/command.ts';
import { actionRefusal, hostAllowed, type Access } from './access.ts';
import { decideAction, failure, type Reply } from './actions.ts';
import { page } from './page.ts';

/** The read-only commands the API serves, with the options each takes as query parameters. */
const endpoints: Record<string, string[]> = {
  'operate:log': ['repo', 'since', 'kind', 'subject', 'command', 'pr', 'limit'],
  'operate:rates': ['repo', 'since'],
  'operate:indicators': ['repo', 'since'],
  'operate:features': ['repo'],
  'operate:decisions': ['repo'],
  'operate:status': [],
  'quality:tradeoff': ['repo', 'window', 'merges'],
};

/** The one write: answering a decision. */
const decidePath = '/api/stage:decide';

export interface Served {
  ctx: CommandContext;
  access: Access;
  port: number;
}

export async function route(served: Served, request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (!hostAllowed(served.access, request, served.port))
    return send(response, failure(403, 'unknown host'));
  if (request.method === 'POST' && url.pathname === decidePath)
    return send(response, await act(served, request));
  if (request.method !== 'GET') return void response.writeHead(405).end();
  if (url.pathname === '/') return void sendPage(response, served.access);
  return send(response, await read(served.ctx, url));
}

async function act(served: Served, request: IncomingMessage): Promise<Reply> {
  const refusal = actionRefusal(served.access, request);
  return refusal ? failure(403, refusal) : decideAction(served.ctx, request);
}

async function read(ctx: CommandContext, url: URL): Promise<Reply> {
  const command = url.pathname.slice('/api/'.length);
  const served = url.pathname.startsWith('/api/') && Object.hasOwn(endpoints, command);
  const options = served ? endpoints[command] : undefined;
  if (!options) return { status: 404, body: '' };
  const flags = options.flatMap((name) => {
    const value = url.searchParams.get(name);
    return value === null ? [] : [`--${name}`, value];
  });
  const { code, output } = await ctx.invoke([command, '--json', ...flags], ctx.cwd);
  return { status: code === exitCodes.ok ? 200 : 400, body: output };
}

function sendPage(response: ServerResponse, access: Access) {
  const html = page({
    actions: access.token !== undefined,
    token: access.embed ? access.token : undefined,
  });
  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
  };
  response.writeHead(200, headers).end(html);
}

function send(response: ServerResponse, { status, body }: Reply) {
  const headers = body ? { 'content-type': 'application/json' } : {};
  response.writeHead(status, headers).end(body);
}
