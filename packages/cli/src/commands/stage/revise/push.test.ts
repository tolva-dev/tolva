import { describe, expect, it } from 'vitest';
import { pullDetails } from '@tolva/runtime/forge/forge.fixtures.ts';
import { pushRepair, type PushMode, type PushSettings } from './push.ts';
import { branch, repository } from './revise.fixtures.ts';

const settings = (fix: string[]): PushSettings => ({
  ...{ fix, lockfile: undefined, lockfiles: [], test: undefined, agent: undefined },
  ...{ isTest: () => false, repository: 'o/r', checks: ['test'], logs: [] },
});

async function repair(mode: PushMode, fix: string[], moved = false) {
  const { root, head } = await repository(
    { 'a.txt': 'ok\n' },
    { 'a.txt': 'bad\n' },
    {
      'b.txt': 'from main\n',
    },
  );
  const headSha = moved ? 'f'.repeat(40) : head;
  return pushRepair(root, pullDetails({ headSha, headRef: branch }), mode, settings(fix));
}

describe('pushRepair', () => {
  it.each<[string, PushMode, string[], boolean, object]>([
    ['the branch moved', 'fix', [], true, { outcome: 'moved', detail: 'the branch moved' }],
    ['the fixes change nothing', 'fix', ['true'], false, { outcome: 'unchanged' }],
    [
      'the base merges cleanly',
      'merge',
      [],
      false,
      { outcome: 'ready', detail: 'merged the base and resolved its conflicts' },
    ],
  ])('reports when %s', async (_, mode, fix, moved, expected) => {
    expect(await repair(mode, fix, moved)).toMatchObject(expected);
  });
});
