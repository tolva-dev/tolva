import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AppForm, AppSetup } from '@tolva/core';

export interface Registration {
  /** The local page that starts the registration in the browser. */
  url: string;
  /** The code the forge sends back once the app is registered. */
  code: Promise<string>;
  close(): Promise<void>;
}

/** Serves the form that posts the manifest, and waits on 127.0.0.1 for the forge to send a code back. */
export async function startRegistration(
  setup: AppSetup,
  request: { name: string; org?: string },
  port: number,
): Promise<Registration> {
  const flow: Flow = { state: randomBytes(16).toString('hex'), received: () => undefined };
  const code = new Promise<string>((resolve) => (flow.received = resolve));
  const server = createServer((req, res) => route(req, res, flow));
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  flow.form = setup.form({ ...request, redirectUrl: `${url}/callback` }, flow.state);
  return { url, code, close: () => new Promise((resolve) => server.close(() => resolve())) };
}

interface Flow {
  state: string;
  form?: AppForm;
  received: (code: string) => void;
}

function route(request: IncomingMessage, response: ServerResponse, flow: Flow) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.pathname === '/' && flow.form) return html(response, 200, formPage(flow.form));
  if (url.pathname !== '/callback') return void response.writeHead(404).end();
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('state') !== flow.state)
    return html(response, 400, page('The registration did not match this tolva run.'));
  flow.received(code);
  html(response, 200, page('The app is registered. Return to the terminal.'));
}

function html(response: ServerResponse, status: number, body: string) {
  response.writeHead(status, { 'content-type': 'text/html; charset=utf-8' }).end(body);
}

function formPage({ action, fields }: AppForm): string {
  const inputs = Object.entries(fields).map(
    ([name, value]) => `<input type="hidden" name="${escape(name)}" value="${escape(value)}">`,
  );
  return page(
    `<form method="post" action="${escape(action)}">${inputs.join('')}` +
      '<button type="submit">Register the tolva app</button></form>' +
      '<script>document.forms[0].submit()</script>',
  );
}

function page(body: string): string {
  return `<!doctype html><html><head><title>tolva app setup</title></head><body>${body}</body></html>`;
}

function escape(text: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '"': '&quot;',
    '<': '&lt;',
    '>': '&gt;',
  };
  return text.replace(/[&"<>]/g, (char) => entities[char] ?? char);
}
