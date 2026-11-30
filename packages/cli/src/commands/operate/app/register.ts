import type { AppSetup, RegisteredApp } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { startRegistration } from './flow.ts';

export type Registered = RegisteredApp;

const codeLifetimeMs = 60 * 60 * 1000;
const signals = ['SIGINT', 'SIGTERM'] as const;

/** The registered app: from `--code`, or from the browser flow through a local page. */
export async function registered(
  context: CommandContext,
  setup: AppSetup,
  request: { name: string; org?: string },
): Promise<RegisteredApp> {
  const given = context.values.code;
  const code = typeof given === 'string' ? given : await browserCode(context, setup, request);
  return setup.convert(code);
}

async function browserCode(
  context: CommandContext,
  setup: AppSetup,
  request: { name: string; org?: string },
): Promise<string> {
  const registration = await startRegistration(setup, request, portOf(context.values.port));
  context.print(`Open ${registration.url} in a browser to register the app ${request.name}.`);
  const code = await untilStopped(registration.code);
  await registration.close();
  if (!code) throw new CliError('stopped before the forge sent the app back');
  return code;
}

/** The code, or nothing once the person stops tolva or the code could no longer be converted. */
async function untilStopped(code: Promise<string>): Promise<string | undefined> {
  let cancel: () => void = () => undefined;
  const stopped = new Promise<undefined>((resolve) => {
    const stop = () => resolve(undefined);
    const timer = setTimeout(stop, codeLifetimeMs);
    signals.forEach((signal) => process.once(signal, stop));
    cancel = () => {
      clearTimeout(timer);
      signals.forEach((signal) => process.off(signal, stop));
    };
  });
  try {
    return await Promise.race([code, stopped]);
  } finally {
    cancel();
  }
}

function portOf(value: unknown): number {
  const port = Number(value ?? 0);
  if (!Number.isInteger(port) || port < 0) throw new CliError('--port must be a port number');
  return port;
}
