import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { requestBody } from '../../../runtime/cli/request-body.ts';
import { slugOf, type WebhookEvent, type WebhookIntake, type WebhookRequest } from '@tolva/forge';

/** A forge's webhook intake with the secret its deliveries must carry. */
export interface ReadyIntake {
  forge: string;
  intake: WebhookIntake;
  secret: string;
}

export interface WebhookOptions {
  host: string;
  port: number;
  intakes: readonly ReadyIntake[];
  /** Hands a verified event's triggers on; false when the daemon does not track its repository. */
  deliver(slug: string, event: WebhookEvent): boolean;
  log(event: Record<string, unknown>): void;
}

/** The largest delivery read; GitLab's push hooks list at most 20 commits. */
const maxBody = 5 * 1024 * 1024;

/**
 * Takes forge webhook deliveries on `host:port`: a POST whose forge's intake accepts it and whose
 * secret matches, checked before the body is read, is read into triggers and handed on. Every
 * verified delivery is answered 202, whether tolva acts on it or not.
 */
export async function startWebhooks(options: WebhookOptions): Promise<Server> {
  const server = createServer((request, response) => {
    void receive(options, request, response).catch(() => response.writeHead(400).end());
  });
  await new Promise<void>((resolve) => server.listen(options.port, options.host, resolve));
  return server;
}

async function receive(
  options: WebhookOptions,
  request: IncomingMessage,
  response: ServerResponse,
) {
  if (request.method !== 'POST') return void response.writeHead(405).end();
  const headers = headersOf(request);
  const ready = options.intakes.find(({ intake }) => intake.accepts({ headers, body: '' }));
  if (!ready) return void response.writeHead(404).end();
  if (!ready.intake.verify({ headers, body: '' }, ready.secret)) {
    options.log({ event: 'webhook', forge: ready.forge, outcome: 'refused' });
    return void response.writeHead(401).end();
  }
  const body = await requestBody(request, maxBody);
  if (body === undefined) return void response.writeHead(413, { connection: 'close' }).end();
  response.writeHead(202).end();
  handOn(options, ready.forge, ready.intake.read({ headers, body }));
}

function handOn(options: WebhookOptions, forge: string, event: WebhookEvent | undefined) {
  if (!event) return;
  const repo = slugOf(event.repo);
  const tracked = options.deliver(repo, event);
  const kinds = event.triggers.map((trigger) => trigger.kind);
  options.log({
    event: 'webhook',
    forge,
    repo,
    triggers: kinds,
    outcome: tracked ? 'queued' : 'untracked',
  });
}

function headersOf(request: IncomingMessage): WebhookRequest['headers'] {
  return Object.fromEntries(
    Object.entries(request.headers).map(([name, value]) => [
      name,
      Array.isArray(value) ? value.join(', ') : value,
    ]),
  );
}
