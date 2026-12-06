import type { IncomingMessage, ServerResponse } from 'node:http';
import { exitCodes, type CommandContext } from '../../../runtime/cli/command.ts';
import { actionRefusal, hostAllowed, type Access } from './access.ts';
import { decideAction, failure, type Reply } from './actions.ts';
import { assets, embeddedElsewhere, pageHeaders, sentFromHere } from './headers.ts';
import { page } from './page.ts';
import { recording } from './recordings.ts';

/** The read-only commands the API serves, with the options each takes as query parameters. */
const endpoints: Record<string, string[]> = {
  'operate:log': ['repo', 'since', 'kind', 'subject', 'command', 'pr', 'limit'],
  'operate:rates': ['repo', 'since'],
  'operate:usage': ['repo', 'since', 'subject'],
  'operate:indicators': ['repo', 'since'],
  'operate:features': ['repo'],
  'operate:decisions': ['repo'],
  'operate:status': [],
  'quality:tradeoff': ['repo', 'window', 'merges'],
};

/** The statuses the server answers with besides the commands' own. */
const statuses = { ok: 200, notFound: 404, notAllowed: 405, failed: 500 };

/** The one write: answering a decision. */
const decidePath = '/api/stage:decide';

export interface Served {
  ctx: CommandContext;
  access: Access;
  port: number;
  /** The recordings directory, served read-only under `/recordings/`. */
  recordings: string;
}

export async function route(served: Served, request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (!hostAllowed(served.access, request, served.port))
    return send(response, failure(403, 'unknown host'));
  if (request.method === 'POST' && url.pathname === decidePath)
    return send(response, await act(served, request));
  if (request.method !== 'GET') return void response.writeHead(statuses.notAllowed).end();
  if (embeddedElsewhere(request)) return send(response, failure(403, 'requested by another site'));
  if (url.pathname.startsWith('/api/')) return send(response, await read(served.ctx, url));
  return sendFile(served, url, request, response).catch(
    () => void response.writeHead(statuses.failed).end(),
  );
}

async function sendFile(
  served: Served,
  url: URL,
  request: IncomingMessage,
  response: ServerResponse,
) {
  const asset = Object.hasOwn(assets, url.pathname) ? assets[url.pathname] : undefined;
  if (asset) return void response.writeHead(statuses.ok, assetHeaders(asset.type)).end(asset.body);
  if (url.pathname.startsWith('/recordings/')) {
    const { status, headers, body } = await recording(
      served.recordings,
      url.pathname.slice('/recordings/'.length),
    );
    return void response.writeHead(status, headers).end(body);
  }
  return sendPage(response, served, url, request);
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

async function sendPage(
  response: ServerResponse,
  served: Served,
  url: URL,
  request: IncomingMessage,
) {
  const { access, ctx } = served;
  const fromHere = sentFromHere(request);
  const token = access.embed ? access.token : undefined;
  const html = await page({ ctx, url, actions: access.token !== undefined, token, fromHere });
  if (html === undefined)
    return void response
      .writeHead(statuses.notFound, { 'content-type': 'text/plain' })
      .end('Not found');
  response.writeHead(statuses.ok, pageHeaders).end(html);
}

function assetHeaders(type: string) {
  return { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
}

function send(response: ServerResponse, { status, body }: Reply) {
  const headers = body ? { 'content-type': 'application/json' } : {};
  response.writeHead(status, headers).end(body);
}
