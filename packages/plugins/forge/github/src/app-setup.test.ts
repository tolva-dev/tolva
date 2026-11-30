import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from './client.ts';
import { lackingPermissions } from './app-manifest.ts';
import { githubAppSetup } from './app-setup.ts';

const request = { name: 'tolva-o', redirectUrl: 'http://127.0.0.1:1/callback' };

function converting(status = 201) {
  const body = { id: 42, slug: 'tolva-o', pem: 'KEY', client_secret: 's' };
  return vi.fn<Fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe('githubAppSetup', () => {
  it('asks for a private app without events and with the permissions tolva writes with', () => {
    const manifest = githubAppSetup().manifest(request) as Record<string, unknown>;
    expect(manifest).toMatchObject({
      name: 'tolva-o',
      public: false,
      redirect_url: request.redirectUrl,
      default_events: [],
      hook_attributes: { active: false },
    });
    expect(manifest.default_permissions).toMatchObject({
      contents: 'write',
      pull_requests: 'write',
      issues: 'write',
      statuses: 'write',
      checks: 'write',
      metadata: 'read',
    });
  });

  it.each([
    [undefined, 'https://github.com/settings/apps/new?state=s1'],
    ['acme', 'https://github.com/organizations/acme/settings/apps/new?state=s1'],
  ])('posts the manifest to the new-app page of %s', (org, action) => {
    const form = githubAppSetup().form({ ...request, ...(org && { org }) }, 's1');
    expect(form.action).toBe(action);
    expect(JSON.parse(form.fields.manifest ?? '')).toMatchObject({ name: 'tolva-o' });
  });

  it('converts the code into the app id, slug, and key', async () => {
    const fetch = converting();
    const app = await githubAppSetup(fetch).convert('c0de');
    expect(app).toEqual({ id: '42', slug: 'tolva-o', privateKey: 'KEY' });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect([url, init?.method]).toEqual([
      'https://api.github.com/app-manifests/c0de/conversions',
      'POST',
    ]);
  });

  it('fails on a rejected code', async () => {
    await expect(githubAppSetup(converting(404)).convert('old')).rejects.toThrow(
      'GitHub POST /app-manifests/old/conversions failed: 404',
    );
  });

  it('links the installation page and writes the owner config section', () => {
    const setup = githubAppSetup();
    expect(setup.installUrl('tolva-o')).toBe('https://github.com/apps/tolva-o/installations/new');
    expect(setup.settings({ id: '42', privateKeyPath: '/k.pem' })).toEqual({
      app: { id: 42, privateKeyPath: '/k.pem' },
    });
  });
});

describe('lackingPermissions', () => {
  const all = {
    contents: 'write',
    pull_requests: 'write',
    issues: 'admin',
    statuses: 'write',
    checks: 'write',
    workflows: 'write',
    metadata: 'read',
  };
  it.each([
    [{ ...all, actions: 'write' }, []],
    [{ ...all, actions: 'read' }, []],
    [all, ['actions: read']],
    [{ ...all, contents: 'read', actions: 'read' }, ['contents: write']],
  ])('lists what %o does not grant', (granted, lacking) => {
    expect(lackingPermissions(granted)).toEqual(lacking);
  });
});
