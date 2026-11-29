import { appJwt } from './app-jwt.ts';
import type { Fetch } from './client.ts';

export interface AppSettings {
  id: string;
  privateKey: string;
}

export type AppApi = <T>(method: string, path: string, token: string) => Promise<T | undefined>;

export interface AppContext {
  api: AppApi;
  jwt(app: AppSettings): string;
  now(): number;
}

export function appContext(fetch: Fetch, baseUrl: string, now: () => number): AppContext {
  return {
    api: appApi(fetch, baseUrl),
    jwt: (app) => appJwt(app.id, app.privateKey, now()),
    now,
  };
}

/** Caches what a loader finds; a miss is asked again next time. */
export function remembered<T>() {
  const values = new Map<string, T>();
  return async (key: string, load: () => Promise<T | undefined>) => {
    const value = values.get(key) ?? (await load());
    if (value !== undefined) values.set(key, value);
    return value;
  };
}

function appApi(fetch: Fetch, baseUrl: string): AppApi {
  return async <T>(method: string, path: string, token: string) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
    if (response.status === 404) return undefined;
    if (!response.ok) {
      throw new Error(
        `GitHub ${method} ${path} failed: ${response.status} ${await response.text()}`,
      );
    }
    return (await response.json()) as T;
  };
}
