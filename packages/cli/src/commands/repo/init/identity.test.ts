import { describe, expect, it } from 'vitest';
import { identitySection } from './identity-body.ts';
import { identityLines, initIdentity, type InitIdentity } from './identity.ts';

const bot = { name: 'a[bot]', email: '1+a[bot]@users.noreply.github.com' };
const noLink = () => undefined;

describe('initIdentity', () => {
  it.each<[Parameters<typeof initIdentity>[0], InitIdentity]>([
    [undefined, { kind: 'user', actor: 'the user token' }],
    [
      { kind: 'user', source: 'GH_TOKEN' },
      { kind: 'user', actor: 'the user token from GH_TOKEN' },
    ],
    [
      { kind: 'app', slug: 'a', installationId: 1, bot },
      { kind: 'app', app: 'a', actor: 'a[bot]', secrets: [] },
    ],
    [
      { kind: 'user', source: 'GH_TOKEN', uninstalledApp: 'a' },
      { kind: 'uninstalled-app', app: 'a', actor: 'the user token from GH_TOKEN' },
    ],
  ])('reads %o', (identity, expected) => {
    expect(initIdentity(identity, noLink, [])).toEqual(expected);
  });
});

describe('identity text', () => {
  const app: InitIdentity = { kind: 'app', app: 'a', actor: 'a[bot]', secrets: [] };

  it('says the CI token posts the gate when the CI cannot mint app tokens', () => {
    expect(identityLines(app, 'o/r')).toEqual(['Acting as the app a (a[bot]).']);
    expect(identitySection(app).join('\n')).toContain("with the CI's own token");
  });

  it('asks to install an app without a known link', () => {
    const uninstalled: InitIdentity = {
      kind: 'uninstalled-app',
      app: 'a',
      actor: 'the user token',
    };
    expect(identityLines(uninstalled, 'o/r')[1]).toBe('Install it on o/r');
  });
});
