import type { InitIdentity } from './identity.ts';

const guide = 'https://github.com/tolva-dev/tolva/blob/main/docs/guides/github-app.md';
const ciToken =
  "the gate workflow posts the `tolva/verify` status and report with the CI's own token";

/** The pull request section that says who tolva acts as and what is left to set up for it. */
export function identitySection(identity: InitIdentity): string[] {
  return ['## Identity', '', ...explained(identity), ''];
}

function explained(identity: InitIdentity): string[] {
  if (identity.kind === 'app') return asApp(identity);
  if (identity.kind === 'uninstalled-app') return uninstalled(identity);
  return [
    `tolva acts on this repository as ${identity.actor}: the pull requests, comments, labels, and`,
    `merges it makes show as that user, and ${ciToken}. Nothing in this pull request depends on`,
    `that token. To act as an app instead, see [the app guide](${guide}).`,
  ];
}

function asApp(identity: Extract<InitIdentity, { kind: 'app' }>): string[] {
  const intro = [
    `tolva acts on this repository as the app \`${identity.app}\`: its pull requests, comments,`,
    `labels, merges, and commits show as \`${identity.actor}\`.`,
  ];
  if (identity.secrets.length === 0)
    return [...intro, `Until the CI can mint app tokens, ${ciToken}.`];
  return [
    ...intro,
    'The gate workflow mints a token of the app, so the `tolva/verify` status and report show as the',
    'app too. Add these repository secrets before merging:',
    '',
    ...identity.secrets.map(({ name, value }) => `- \`${name}\`: ${value}`),
  ];
}

function uninstalled(identity: Extract<InitIdentity, { kind: 'uninstalled-app' }>): string[] {
  const where = identity.installUrl ? ` at ${identity.installUrl}` : '';
  return [
    `The app \`${identity.app}\` is configured but not installed on this repository, so tolva acts as`,
    `${identity.actor} and ${ciToken}. Install the app${where}, then`,
    'add the app token step from [the app guide](' + guide + ') to the gate workflow.',
  ];
}
