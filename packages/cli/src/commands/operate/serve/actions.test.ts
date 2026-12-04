import { mkdir } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { decideCommand } from '../../stage/decide/index.ts';
import { serveCommand } from './index.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

interface Call {
  positionals: string[];
  cwd: string;
  dryRun: boolean;
}

describe('operate:serve owner actions', () => {
  it('answers through stage:decide in the clone, only from its page with the token', async () => {
    const calls: Call[] = [];
    const server = await start([fakeDecide(calls)]);
    const html = (await call(server, 'GET', '/')).body;
    expect(html).toContain(`<meta name="tolva-token" content="${server.token}" />`);
    const answer = { repo: 'o/r', number: 5, verb: 'accept', argument: 'fp', reason: 'looks fine' };
    const ok = await call(server, 'POST', '/api/stage:decide', answer, server.headers);
    expect(ok.status).toBe(200);
    expect(JSON.parse(ok.body)).toMatchObject({
      schema: 'tolva.stage.decide/v1',
      result: { number: 5 },
    });
    expect(calls).toEqual([
      { positionals: ['5', 'accept', 'fp', 'looks', 'fine'], cwd: server.clone, dryRun: false },
    ]);
    await server.stop();
  });

  it.each([
    ['no token', { origin: 'self' }, 403, 'missing or wrong x-tolva-token'],
    ['a wrong token', { origin: 'self', token: 'nope' }, 403, 'missing or wrong x-tolva-token'],
    ['another origin', { origin: 'https://evil.example', token: 'right' }, 403, 'another origin'],
    [
      'a rebound host name',
      { origin: 'self', token: 'right', host: 'evil.example' },
      403,
      'unknown host',
    ],
    [
      'a form post',
      { origin: 'self', token: 'right', type: 'text/plain' },
      415,
      'application/json',
    ],
  ])('refuses %s', async (_, refused, status, message) => {
    const how: { origin: string; token?: string; host?: string; type?: string } = refused;
    const calls: Call[] = [];
    const server = await start([fakeDecide(calls)]);
    const host = how.host ? `${how.host}:${server.port}` : server.host;
    const headers = {
      host,
      origin: how.origin === 'self' ? `http://${host}` : how.origin,
      'content-type': how.type ?? 'application/json',
      ...(how.token && { 'x-tolva-token': how.token === 'right' ? server.token : how.token }),
    };
    const reply = await call(
      server,
      'POST',
      '/api/stage:decide',
      { repo: 'o/r', number: 5, verb: 'reject' },
      headers,
    );
    expect(reply.status).toBe(status);
    expect(reply.body).toContain(message);
    expect(calls).toEqual([]);
    await server.stop();
  });

  it.each([
    ['a bad body', { repo: 'o/r', number: -1, verb: 'reject' }, 400, 'bad request'],
    [
      'an unknown field',
      { repo: 'o/r', number: 5, verb: 'reject', as: 'tolva' },
      400,
      'bad request',
    ],
    [
      'a repository without a clone',
      { repo: 'o/none', number: 5, verb: 'reject' },
      404,
      'no clone of o/none',
    ],
  ])('rejects %s', async (_, body, status, message) => {
    const calls: Call[] = [];
    const server = await start([fakeDecide(calls)]);
    const reply = await call(server, 'POST', '/api/stage:decide', body, server.headers);
    expect([reply.status, reply.body]).toEqual([status, expect.stringContaining(message)]);
    expect(calls).toEqual([]);
    await server.stop();
  });

  it('passes the refusal of stage:decide when only the App credential exists', async () => {
    const refuse = async () => Promise.reject(new Error('no personal GitHub token to answer with'));
    const server = await start([decideCommand(refuse) as Command]);
    const body = { repo: 'o/r', number: 5, verb: 'reject' };
    const reply = await call(server, 'POST', '/api/stage:decide', body, server.headers);
    expect(reply.status).toBe(400);
    expect(JSON.parse(reply.body)).toEqual({
      errors: [{ message: 'no personal GitHub token to answer with' }],
    });
    await server.stop();
  });

  it('passes --dry-run on to stage:decide', async () => {
    const calls: Call[] = [];
    const server = await start([fakeDecide(calls)], ['--dry-run']);
    await call(
      server,
      'POST',
      '/api/stage:decide',
      { repo: 'o/r', number: 9, verb: 'park' },
      server.headers,
    );
    expect(calls).toMatchObject([{ positionals: ['9', 'park'], dryRun: true }]);
    await server.stop();
  });
});

function fakeDecide(calls: Call[]): Command {
  return {
    name: 'stage:decide',
    aliases: [],
    scope: 'forge',
    summary: 'fake',
    options: {},
    run: async ({ positionals, cwd, dryRun }: CommandContext) => {
      calls.push({ positionals, cwd, dryRun });
      return { result: { number: Number(positionals[0]) }, effects: [], exitCode: exitCodes.ok };
    },
    render: () => '',
  };
}

async function start(commands: Command[], flags: string[] = []) {
  const cache = await temporaryDirectory('tolva-serve-');
  const clone = join(cache, 'tolva', 'clones', 'o', 'r');
  await mkdir(join(clone, '.git'), { recursive: true });
  const io = fakeIo({}, { env: { XDG_CACHE_HOME: cache } });
  const serving = run(
    ['operate:serve', '--port', '0', ...flags],
    [serveCommand as Command, ...commands],
    io,
  );
  await expect.poll(() => io.out[1]).toMatch(/^Owner actions take x-tolva-token: [0-9a-f]{64}$/);
  const port = Number(/:(\d+)$/.exec(io.out[0] ?? '')?.[1]);
  const token = (io.out[1] ?? '').split(': ')[1] ?? '';
  const host = `127.0.0.1:${port}`;
  const headers = {
    host,
    origin: `http://${host}`,
    'content-type': 'application/json',
    'x-tolva-token': token,
  };
  const stop = async () => {
    process.emit('SIGTERM');
    expect(await serving).toBe(0);
  };
  return { port, token, host, headers, clone, stop };
}

function call(
  server: { port: number },
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const sent = httpRequest(
      { host: '127.0.0.1', port: server.port, method, path, headers },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () =>
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() }),
        );
      },
    );
    sent.on('error', reject);
    sent.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
