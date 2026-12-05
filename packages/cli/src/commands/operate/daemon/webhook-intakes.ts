import type { Server } from 'node:http';
import type { WebhookEvent } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { readUtf8 } from '../../../runtime/forge/forge.ts';
import { credentialSources, type IdentitySources } from '../../../runtime/forge/identity.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { startWebhooks, type ReadyIntake } from './webhook.ts';

/** Where `--webhook` listens: `port` on 127.0.0.1, or `host:port`. */
export function webhookAddress(value: unknown): { host: string; port: number } | undefined {
  if (value === undefined) return undefined;
  const match = /^(?:(.+):)?(\d+)$/.exec(String(value));
  const port = Number(match?.[2]);
  if (!match || !Number.isInteger(port) || port < 1 || port > 65_535)
    throw new CliError('--webhook must be a port or host:port');
  return { host: match[1] ?? '127.0.0.1', port };
}

/** The forges with webhooks whose secret the owner configured; refused when there is none. */
export async function readyIntakes(
  forges: Registry['forges'],
  sources: IdentitySources,
): Promise<ReadyIntake[]> {
  const ready = await Promise.all(
    forges.map(async ({ id, webhook }) => {
      const secret = webhook && (await webhook.secret(credentialSources(id, sources)));
      return webhook && secret ? [{ forge: id, intake: webhook, secret }] : [];
    }),
  );
  const intakes = ready.flat();
  if (intakes.length === 0)
    throw new CliError(
      '--webhook needs a webhook secret: configure one for a forge that has webhooks',
    );
  return intakes;
}

export interface WebhookSetup {
  address: { host: string; port: number };
  intakes: readonly ReadyIntake[];
}

/** With `--webhook`: where to listen and the forges ready to take deliveries. */
export async function webhookIntakes(
  ctx: Pick<CommandContext, 'values' | 'env' | 'home' | 'config'>,
  forges: Registry['forges'],
): Promise<WebhookSetup | undefined> {
  const address = webhookAddress(ctx.values.webhook);
  if (!address) return undefined;
  const { env, home, config } = ctx;
  const sources = { env, home, owner: config.owner, readFile: readUtf8 };
  return { address, intakes: await readyIntakes(forges, sources) };
}

/** Listens for the deliveries of the ready intakes, if any, handing their triggers to `receive`. */
export async function listenForWebhooks(
  setup: WebhookSetup | undefined,
  receive: (slug: string, triggers: WebhookEvent['triggers']) => boolean,
  log: (event: Record<string, unknown>) => void,
): Promise<Server | undefined> {
  if (!setup) return undefined;
  const { address, intakes } = setup;
  const deliver = (slug: string, event: WebhookEvent) => receive(slug, event.triggers);
  log({ event: 'webhooks', ...address, forges: intakes.map(({ forge }) => forge) });
  return startWebhooks({ ...address, intakes, deliver, log });
}
