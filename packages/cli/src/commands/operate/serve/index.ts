import { createServer } from 'node:http';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { stopSignal } from '../../../runtime/cli/stop.ts';
import { accessOf, tokenHeader, urlHost, type Access } from './access.ts';
import { route } from './route.ts';
import { recordingsPath } from '../../../runtime/recordings/location.ts';

export interface ServeResult {
  url: string;
}

export const serveCommand: Command<ServeResult> = {
  name: 'operate:serve',
  aliases: [],
  scope: 'process',
  summary: 'Serve the web UI, its HTTP API, and owner decisions on 127.0.0.1',
  options: { port: { type: 'string' }, host: { type: 'string' } },
  run: async (ctx) => ({ result: await serve(ctx), effects: [], exitCode: exitCodes.ok }),
  render: ({ url }) => `Stopped serving ${url}`,
};

async function serve(ctx: CommandContext): Promise<ServeResult> {
  const port = Number(ctx.values.port ?? 7879);
  if (!Number.isInteger(port) || port < 0) throw new CliError('--port must be a port number');
  const host = typeof ctx.values.host === 'string' ? ctx.values.host : '127.0.0.1';
  const access = accessOf(host, ctx.config.owner?.serve);
  const stop = stopSignal();
  const served = { ctx, access, port, recordings: recordingsPath(ctx.env, ctx.home) };
  const server = createServer((request, response) => void route(served, request, response));
  await new Promise<void>((resolve) => server.listen(port, host, resolve));
  served.port = (server.address() as { port: number }).port;
  const url = `http://${urlHost(host)}:${served.port}`;
  ctx.print(`Serving ${url}`);
  ctx.print(actionsLine(access, ctx.config.owner?.serve?.token !== undefined));
  while (await stop.wait(86_400_000));
  stop.dispose();
  await new Promise((resolve) => server.close(resolve));
  return { url };
}

function actionsLine(access: Access, configured: boolean): string {
  if (access.token === undefined)
    return 'Owner actions are off: not loopback, and the owner config sets no serve.remoteActions and serve.token';
  const token = configured ? 'the serve.token of the owner config' : access.token;
  return `Owner actions take ${tokenHeader}: ${token}`;
}
