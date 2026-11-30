import type { AppSetup, Effect } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { ownerConfigPath } from '../../../runtime/config/config.ts';
import { ownerRegistry } from '../../../runtime/plugins.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { registered, type Registered } from './register.ts';
import { keyPath, saveApp } from './save.ts';

export interface AppResult {
  forge: string;
  /** The manifest the forge is asked to register, with `--dry-run`. */
  manifest?: unknown;
  app?: { id: string; slug: string };
  privateKeyPath: string;
  configPath: string;
  installUrl?: string;
}

interface AppForge {
  id: string;
  setup: AppSetup;
}

/** `forges` replaces the built-in and owner forges, for tests. */
export function appCommand(forges?: Registry['forges']) {
  const command: Command<AppResult> = {
    name: 'operate:app',
    aliases: [],
    scope: 'forge',
    summary: "Register tolva's app on the forge and point the owner config at its private key",
    options: {
      name: { type: 'string' },
      org: { type: 'string' },
      code: { type: 'string' },
      port: { type: 'string' },
      forge: { type: 'string' },
    },
    acceptsConfigIssues: true,
    run: async (context) =>
      setUp(
        context,
        appForge(forges ?? (await ownerRegistry(context)).forges, context.values.forge),
      ),
    render: renderApp,
  };
  return command;
}

async function setUp(context: CommandContext, forge: AppForge) {
  const configPath = ownerConfigPath(context);
  const request = requestOf(context.values, context.env.USER);
  if (context.dryRun) {
    const manifest = forge.setup.manifest({ ...request, redirectUrl: 'http://127.0.0.1/callback' });
    const privateKeyPath = keyPath(configPath, request.name);
    const result = { forge: forge.id, manifest, privateKeyPath, configPath };
    return { result, effects: effects(request.name, result, false), exitCode: exitCodes.ok };
  }
  const app = await registered(context, forge.setup, request);
  return saved(forge, app, configPath);
}

async function saved(forge: AppForge, app: Registered, configPath: string) {
  const paths = await saveApp(forge, app, configPath);
  const result = {
    forge: forge.id,
    app: { id: app.id, slug: app.slug },
    ...paths,
    installUrl: forge.setup.installUrl(app.slug),
  };
  return { result, effects: effects(app.slug, result, true), exitCode: exitCodes.ok };
}

function appForge(forges: Registry['forges'], id: unknown): AppForge {
  const forge = forges.find((entry) => entry.appSetup && (id === undefined || entry.id === id));
  if (!forge?.appSetup)
    throw new CliError(
      `no registered forge${id ? ` named ${String(id)}` : ''} can register an app`,
    );
  return { id: forge.id, setup: forge.appSetup };
}

/** The app's name: `--name`, else `tolva-` and the owner, which the person may change on the forge's page. */
function requestOf(values: Record<string, unknown>, user: string | undefined) {
  const org = typeof values.org === 'string' ? values.org : undefined;
  const name = typeof values.name === 'string' ? values.name : `tolva-${org ?? user ?? 'app'}`;
  return { name, ...(org && { org }) };
}

function effects(
  app: string,
  paths: { privateKeyPath: string; configPath: string },
  applied: boolean,
): Effect[] {
  return [
    { kind: 'register-app', target: app, applied },
    { kind: 'write-file', target: paths.privateKeyPath, applied },
    { kind: 'write-file', target: paths.configPath, applied },
  ];
}

function renderApp(result: AppResult): string {
  if (result.manifest) return JSON.stringify(result.manifest, null, 2);
  return [
    `Registered the app ${result.app?.slug} (id ${result.app?.id}).`,
    `Private key: ${result.privateKeyPath}`,
    `Owner config: ${result.configPath}`,
    `Install it on repositories: ${result.installUrl}`,
    'Then run `tolva repo:doctor` in a repository to check the identity.',
  ].join('\n');
}
