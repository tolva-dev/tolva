import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { exitCodes, type CommandContext } from '../../../runtime/cli/command.ts';
import { repositoryRoot } from '../repository-root.ts';

/** What the page posts to `/api/stage:decide`: the same words `tolva decide` takes. */
const decideRequest = z.strictObject({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  number: z.int().positive(),
  verb: z.string().regex(/^[a-z][a-z0-9-]*$/),
  argument: z
    .string()
    .regex(/^\S{1,200}$/)
    .optional(),
  reason: z.string().max(2000).optional(),
});

export type DecideRequest = z.infer<typeof decideRequest>;

export interface Reply {
  status: number;
  body: string;
}

const maxBody = 16_384;

/**
 * Answers a decision by invoking `stage:decide` in the repository's clone, so the answer is posted
 * as the person exactly as `tolva decide` posts it; the reply is its envelope.
 */
export async function decideAction(ctx: CommandContext, request: IncomingMessage): Promise<Reply> {
  if (!request.headers['content-type']?.startsWith('application/json'))
    return failure(415, 'send application/json');
  const parsed = decideRequest.safeParse(await readJson(request));
  if (!parsed.success) return failure(400, `bad request: ${parsed.error.issues[0]?.message}`);
  const root = await repositoryRoot(ctx, parsed.data.repo).catch(() => undefined);
  if (!root) return failure(404, `no clone of ${parsed.data.repo}`);
  const { code, output } = await ctx.invoke(decideArgv(parsed.data, ctx.dryRun), root.root);
  return { status: code === exitCodes.error ? 400 : 200, body: envelopeText(output) };
}

/** `stage:decide --json -- <number> <verb> [argument] [reason…]`; `--` keeps words from being flags. */
export function decideArgv(request: DecideRequest, dryRun: boolean): string[] {
  const words = [request.argument, ...(request.reason ?? '').split(/\s+/)].filter(
    (word): word is string => Boolean(word),
  );
  const flags = ['--json', ...(dryRun ? ['--dry-run'] : [])];
  return ['stage:decide', ...flags, '--', String(request.number), request.verb, ...words];
}

export function failure(status: number, message: string): Reply {
  return { status, body: JSON.stringify({ errors: [{ message }] }) };
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBody) return undefined;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return undefined;
  }
}

function envelopeText(output: string): string {
  try {
    return JSON.stringify(JSON.parse(output));
  } catch {
    return JSON.stringify({ errors: [{ message: output.replace(/^tolva: /, '').trim() }] });
  }
}
