import type { AppForm, AppRequest } from '@tolva/plugin';

export type Access = 'read' | 'write';

/** What tolva writes and reads through the app; it polls, so it subscribes to no events. */
export const appPermissions: Readonly<Record<string, Access>> = {
  contents: 'write',
  pull_requests: 'write',
  issues: 'write',
  statuses: 'write',
  checks: 'write',
  workflows: 'write',
  actions: 'read',
  metadata: 'read',
};

const home = 'https://github.com/tolva-dev/tolva';

/** The GitHub App manifest: private, no webhook, the permissions above. */
export function appManifest({ name, redirectUrl }: AppRequest) {
  return {
    name,
    url: home,
    hook_attributes: { url: home, active: false },
    redirect_url: redirectUrl,
    public: false,
    default_permissions: appPermissions,
    default_events: [],
  };
}

/** The form that posts the manifest to the person's or the organization's new-app page. */
export function manifestForm(request: AppRequest, state: string): AppForm {
  const owner = request.org ? `organizations/${encodeURIComponent(request.org)}/` : '';
  return {
    action: `https://github.com/${owner}settings/apps/new?state=${encodeURIComponent(state)}`,
    fields: { manifest: JSON.stringify(appManifest(request)) },
  };
}

export function installUrl(slug: string): string {
  return `https://github.com/apps/${encodeURIComponent(slug)}/installations/new`;
}

/** The permissions an installation lacks, as `name: access`; write covers read. */
export function lackingPermissions(granted: Record<string, string>): string[] {
  return Object.entries(appPermissions)
    .filter(([name, access]) => !covers(granted[name], access))
    .map(([name, access]) => `${name}: ${access}`);
}

/** Whether an installation's grant gives the access; write covers read. */
export function covers(granted: string | undefined, needed: Access): boolean {
  if (needed === 'read') return granted === 'read' || granted === 'write' || granted === 'admin';
  return granted === 'write' || granted === 'admin';
}
