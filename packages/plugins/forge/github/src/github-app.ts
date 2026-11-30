import { slugOf, type GitAuthor, type RepoRef } from '@tolva/forge';
import { appContext, remembered, type AppContext, type AppSettings } from './app-api.ts';
import type { Fetch } from './client.ts';

export type { AppSettings } from './app-api.ts';

export interface Installation {
  id: number;
  token: string;
  bot: GitAuthor;
  /** What the installation grants, by permission name: `read`, `write`, or `admin`. */
  permissions: Record<string, string>;
}

interface InstallationRecord {
  id: number;
  permissions?: Record<string, string>;
}

/** The app's slug, and its installation on the repository unless it is not installed there. */
export interface AppAccess {
  slug: string;
  installation?: Installation;
}

export interface AppAuth {
  access(app: AppSettings, repo: RepoRef): Promise<AppAccess>;
}

export interface AppAuthOptions {
  fetch?: Fetch;
  baseUrl?: string;
  now?: () => number;
}

const refreshMarginMs = 5 * 60 * 1000;

/** Mints installation tokens for GitHub Apps, caching them until shortly before they expire. */
export function appAuth({
  fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
  now = Date.now,
}: AppAuthOptions = {}): AppAuth {
  const context = appContext(fetch, baseUrl, now);
  const [slugOfApp, installationOf] = [appSlugs(context), installations(context)];
  const [tokenOf, botOf] = [installationTokens(context), botUsers(context)];
  return {
    access: async (app, repo) => {
      const slug = await slugOfApp(app);
      if (!slug) throw new Error(`GitHub App ${app.id} was not found`);
      const found = await installationOf(app, repo);
      if (!found) return { slug };
      const { id, permissions = {} } = found;
      const token = await tokenOf(app, id);
      const bot = await botOf(app, slug, token);
      return { slug, installation: { id, token, bot, permissions } };
    },
  };
}

function appSlugs({ api, jwt }: AppContext) {
  const slugs = remembered<string>();
  return (app: AppSettings) =>
    slugs(app.id, async () => (await api<{ slug: string }>('GET', '/app', jwt(app)))?.slug);
}

function installations({ api, jwt }: AppContext) {
  const found = remembered<InstallationRecord>();
  return (app: AppSettings, repo: RepoRef) =>
    found(`${app.id}:${slugOf(repo)}`, () =>
      api<InstallationRecord>('GET', `/repos/${slugOf(repo)}/installation`, jwt(app)),
    );
}

function installationTokens({ api, jwt, now }: AppContext) {
  const tokens = new Map<string, { token: string; expiresAt: number }>();
  return async (app: AppSettings, id: number) => {
    const cached = tokens.get(`${app.id}:${id}`);
    if (cached && cached.expiresAt - now() > refreshMarginMs) return cached.token;
    const path = `/app/installations/${id}/access_tokens`;
    const minted = await api<{ token: string; expires_at: string }>('POST', path, jwt(app));
    if (!minted) throw new Error(`GitHub App ${app.id} has no installation ${id}`);
    tokens.set(`${app.id}:${id}`, {
      token: minted.token,
      expiresAt: Date.parse(minted.expires_at),
    });
    return minted.token;
  };
}

function botUsers({ api }: AppContext) {
  const bots = remembered<GitAuthor>();
  return async (app: AppSettings, slug: string, token: string) => {
    const login = `${slug}[bot]`;
    const bot = await bots(app.id, async () => {
      const user = await api<{ id: number }>('GET', `/users/${encodeURIComponent(login)}`, token);
      return user && { name: login, email: `${user.id}+${login}@users.noreply.github.com` };
    });
    if (!bot) throw new Error(`GitHub App ${slug} has no bot user ${login}`);
    return bot;
  };
}
