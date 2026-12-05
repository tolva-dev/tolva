import type { AddressInfo } from 'node:net';
import type { WebhookIntake } from '@tolva/forge';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startWebhooks, type WebhookOptions } from './webhook.ts';

const event = { repo: { owner: 'g', name: 'p' }, triggers: [{ kind: 'base-moved', sha: 'c1' }] };
const intake: WebhookIntake = {
  accepts: ({ headers }) => headers['x-forge-event'] !== undefined,
  secret: async () => 's3cret',
  verify: ({ headers }, secret) => headers['x-forge-token'] === secret,
  read: ({ body }) => (body === 'push' ? (event as ReturnType<WebhookIntake['read']>) : undefined),
};

describe('startWebhooks', () => {
  const servers: { close(): void }[] = [];
  afterEach(() => servers.splice(0).forEach((server) => server.close()));

  async function started(overrides: Partial<WebhookOptions> = {}) {
    const options = {
      host: '127.0.0.1',
      port: 0,
      intakes: [{ forge: 'forge', intake, secret: 's3cret' }],
      deliver: vi.fn(() => true),
      log: vi.fn(),
      ...overrides,
    };
    const server = await startWebhooks(options);
    servers.push(server);
    const { port } = server.address() as AddressInfo;
    const post = (headers: Record<string, string>, body = 'push', method = 'POST') =>
      fetch(`http://127.0.0.1:${port}/`, { method, headers, ...(method === 'POST' && { body }) });
    return { options, post };
  }

  it('hands a verified delivery on and answers 202', async () => {
    const { options, post } = await started();
    const response = await post({ 'x-forge-event': 'push', 'x-forge-token': 's3cret' });
    expect(response.status).toBe(202);
    expect(options.deliver).toHaveBeenCalledWith('g/p', event);
    expect(options.log).toHaveBeenCalledWith({
      event: 'webhook',
      forge: 'forge',
      repo: 'g/p',
      triggers: ['base-moved'],
      outcome: 'queued',
    });
  });

  it.each([
    ['a wrong secret', { 'x-forge-event': 'push', 'x-forge-token': 'guess' }, 'POST', 401],
    ['no secret', { 'x-forge-event': 'push' }, 'POST', 401],
    ['no forge', { 'x-other': 'push' }, 'POST', 404],
    ['a GET', { 'x-forge-event': 'push', 'x-forge-token': 's3cret' }, 'GET', 405],
  ])('refuses %s', async (_, headers, method, status) => {
    const { options, post } = await started();
    expect((await post(headers, 'push', method)).status).toBe(status);
    expect(options.deliver).not.toHaveBeenCalled();
  });

  it('answers 202 to a verified event tolva ignores, handing nothing on', async () => {
    const { options, post } = await started();
    const response = await post({ 'x-forge-event': 'x', 'x-forge-token': 's3cret' }, 'other');
    expect(response.status).toBe(202);
    expect(options.deliver).not.toHaveBeenCalled();
  });
});
