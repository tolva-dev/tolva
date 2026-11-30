import type { WorkflowSecret } from '@tolva/core';
import type { Identity } from '@tolva/forge';
import { originOf } from '../../../runtime/forge/forge.ts';
import type { Registry } from '../../../runtime/registry.ts';

/** Who tolva will act as on the repository, and what the owner has left to do for it. */
export type InitIdentity =
  | { kind: 'app'; app: string; actor: string; secrets: WorkflowSecret[] }
  | { kind: 'uninstalled-app'; app: string; actor: string; installUrl?: string }
  | { kind: 'user'; actor: string };

export type InstallUrlOf = (app: string) => string | undefined;
export type InstallUrlFor = (root: string, forges?: Registry['forges']) => Promise<InstallUrlOf>;

export function initIdentity(
  identity: Identity | undefined,
  installUrl: InstallUrlOf,
  secrets: WorkflowSecret[],
): InitIdentity {
  if (identity?.kind === 'app')
    return { kind: 'app', app: identity.slug, actor: identity.bot.name, secrets };
  const actor = identity ? `the user token from ${identity.source}` : 'the user token';
  const app = identity?.uninstalledApp;
  if (!app) return { kind: 'user', actor };
  const url = installUrl(app);
  return { kind: 'uninstalled-app', app, actor, ...(url && { installUrl: url }) };
}

/** Where the origin's forge installs an app, when it has apps. */
export async function originInstallUrl(
  root: string,
  forges?: Registry['forges'],
): Promise<InstallUrlOf> {
  const setup = (await originOf(root, forges).catch(() => undefined))?.provider.appSetup;
  return (app) => setup?.installUrl(app);
}

/** The lines `init` prints about the identity: who acts, and a warning when the app is not installed. */
export function identityLines(identity: InitIdentity, repo: string): string[] {
  if (identity.kind === 'user') return [`Acting as ${identity.actor}.`];
  if (identity.kind === 'app') {
    const secrets = identity.secrets.map(({ name }) => name).join(', ');
    return [
      `Acting as the app ${identity.app} (${identity.actor}).`,
      ...(secrets ? [`Add these repository secrets before merging: ${secrets}`] : []),
    ];
  }
  const install = identity.installUrl ? `: ${identity.installUrl}` : '';
  return [
    `Warning: the app ${identity.app} is configured but not installed on ${repo}; acting as ${identity.actor}.`,
    `Install it on ${repo}${install}`,
  ];
}
