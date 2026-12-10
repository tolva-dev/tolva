import { sameSecret } from '@tolva/forge';
import type { CredentialSources, WebhookIntake } from '@tolva/plugin';
import { checkedSettings } from './identity.ts';
import { readSecret, type SecretPlace } from './secrets.ts';
import { eventOf } from './webhook-events.ts';

const secretPlace: SecretPlace = {
  variable: 'GITLAB_WEBHOOK_SECRET',
  setting: 'webhookSecret',
  what: 'GitLab webhook secret',
  fix: 'Set GITLAB_WEBHOOK_SECRET, or forges.gitlab.webhookSecret or forges.gitlab.webhookSecretPath',
};

/** GitLab's project webhooks: `X-Gitlab-Event` names the hook, `X-Gitlab-Token` carries the secret. */
export function gitlabWebhook(hosts: readonly string[]): WebhookIntake {
  return {
    accepts: ({ headers }) => headers['x-gitlab-event'] !== undefined,
    secret: async (sources: CredentialSources) => {
      const settings = checkedSettings(sources.settings, secretPlace.fix);
      return (await readSecret(sources, settings, secretPlace))?.value;
    },
    verify: ({ headers }, secret) => sameSecret(headers['x-gitlab-token'], secret),
    read: (request) => eventOf(request, hosts),
  };
}
