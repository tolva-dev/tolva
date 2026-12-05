import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { pinActions } from './pins.ts';

describe('pinActions', () => {
  it('pins actions in a subdirectory to one lookup of their repository’s latest release', async () => {
    const latestRelease = vi.fn(async (repo: string) => (repo === 'o/r' ? 'v1.2.0' : undefined));
    const resolveRef = vi.fn(async () => 'abc');
    const forge = fakeForge({ latestRelease, resolveRef });
    const pins = await pinActions(forge, ['o/r/actions/a', 'o/r/actions/b', 'x/y', 'k/n'], {
      'k/n': 'def # v2',
    });
    expect(Object.fromEntries(pins)).toEqual({
      'o/r/actions/a': 'o/r/actions/a@abc # v1.2.0',
      'o/r/actions/b': 'o/r/actions/b@abc # v1.2.0',
      'k/n': 'k/n@def # v2',
    });
    expect(latestRelease.mock.calls.map(([repo]) => repo)).toEqual(['o/r', 'x/y']);
  });

  it('pins a reference the forge cannot resolve to the version its package was published as', async () => {
    const forge = fakeForge({ latestRelease: vi.fn(async () => undefined) });
    const published = vi.fn(async (reference: string) =>
      reference === 'tolva-dev/tolva' ? '1.4.2' : undefined,
    );
    const pins = await pinActions(forge, ['tolva-dev/tolva', 'x/y'], {}, published);
    expect(Object.fromEntries(pins)).toEqual({
      'tolva-dev/tolva': 'tolva-dev/tolva@v1.4.2 # v1.4.2',
    });
  });
});
