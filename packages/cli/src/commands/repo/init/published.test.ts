import type { CiWorkflow, Ecosystem, ReleaseHistorySource } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { publishedVersion } from './published.ts';

const npm = { registry: 'npm' } as ReleaseHistorySource;
const ecosystems = [{ releaseHistories: [npm] }] as unknown as Ecosystem[];
const workflow = {
  packages: { 'tolva-dev/tolva': { registry: 'npm', name: '@tolva/cli' } },
} as unknown as CiWorkflow;

describe('publishedVersion', () => {
  it('reads the latest version of the package through the ecosystem that knows its registry', async () => {
    const releases = vi.fn(async () => ({ latest: '1.4.2', dates: {} }));
    const published = publishedVersion(workflow, { ecosystems, releases });
    expect(await published('tolva-dev/tolva')).toBe('1.4.2');
    expect(releases).toHaveBeenCalledWith(npm, '@tolva/cli');
  });

  it.each([
    ['a reference with no package', 'x/y', ecosystems, true],
    ['no ecosystem for the registry', 'tolva-dev/tolva', [], true],
    ['registry lookups off', 'tolva-dev/tolva', ecosystems, false],
  ])('answers nothing for %s', async (_, reference, known, lookups) => {
    const releases = vi.fn(async () => ({ latest: '1.4.2', dates: {} }));
    const published = publishedVersion(workflow, {
      ecosystems: known as Ecosystem[],
      ...(lookups && { releases }),
    });
    expect(await published(reference as string)).toBeUndefined();
  });
});
