import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { stopSignal } from '../../../runtime/cli/stop.ts';
import { page } from './page.ts';

/** The read-only commands the API serves, with the options each takes as query parameters. */
const endpoints: Record<string, string[]> = {
  'operate:log': ['repo', 'since', 'kind', 'subject', 'command', 'pr', 'limit'],
  'operate:rates': ['repo', 'since'],
  'operate:indicators': ['repo', 'since'],
  'operate:features': ['repo'],
};

export interface ServeResult {
  url: string;
}

export const serveCommand: Command<ServeResult> = {
  name: 'operate:serve',
  aliases: [],
  scope: 'process',
  summary: 'Serve the web UI and a read-only HTTP API over the run log on 127.0.0.1',
  options: { port: { type: 'string' } },
  run: async (ctx) => ({ result: await serve(ctx), effects: [], exitCode: exitCodes.ok }),
  render: ({ url }) => `Stopped serving ${url}`,
};

async function serve(ctx: CommandContext): Promise<ServeResult> {
  const port = Number(ctx.values.port ?? 7879);
  if (!Number.isInteger(port) || port < 0) throw new CliError('--port must be a port number');
  const stop = stopSignal();
  const server = createServer((request, response) => void route(ctx, request, response));
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  ctx.print(`Serving ${url}`);
  while (await stop.wait(86_400_000));
  stop.dispose();
  await new Promise((resolve) => server.close(resolve));
  return { url };
}

async function route(ctx: CommandContext, request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (request.method !== 'GET') return void response.writeHead(405).end();
  if (url.pathname === '/')
    return void response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  const command = url.pathname.slice('/api/'.length);
  const served = url.pathname.startsWith('/api/') && Object.hasOwn(endpoints, command);
  const options = served ? endpoints[command] : undefined;
  if (!options) return void response.writeHead(404).end();
  const flags = options.flatMap((name) => {
    const value = url.searchParams.get(name);
    return value === null ? [] : [`--${name}`, value];
  });
  const { code, output } = await ctx.invoke([command, '--json', ...flags], ctx.cwd);
  response
    .writeHead(code === exitCodes.ok ? 200 : 400, { 'content-type': 'application/json' })
    .end(output);
}
