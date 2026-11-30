import type { AppSetup, RegisteredApp } from '@tolva/plugin';
import { appManifest, installUrl, manifestForm } from './app-manifest.ts';
import type { Fetch } from './client.ts';

interface Conversion {
  id: number;
  slug: string;
  pem: string;
}

/** Registers the tolva GitHub App through the manifest flow. */
export function githubAppSetup(
  fetch: Fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
): AppSetup {
  return {
    manifest: appManifest,
    form: manifestForm,
    convert: (code) => convert(fetch, baseUrl, code),
    installUrl,
    settings: ({ id, privateKeyPath }) => ({
      app: { id: /^\d+$/.test(id) ? Number(id) : id, privateKeyPath },
    }),
  };
}

async function convert(fetch: Fetch, baseUrl: string, code: string): Promise<RegisteredApp> {
  const path = `/app-manifests/${encodeURIComponent(code)}/conversions`;
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { accept: 'application/vnd.github+json' },
  });
  if (!response.ok)
    throw new Error(`GitHub POST ${path} failed: ${response.status} ${await response.text()}`);
  const { id, slug, pem } = (await response.json()) as Conversion;
  return { id: String(id), slug, privateKey: pem };
}
