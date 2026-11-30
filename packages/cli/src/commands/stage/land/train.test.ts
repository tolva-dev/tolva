import { describe, expect, it, vi } from 'vitest';
import type { Gate, PullRequestDetails } from '@tolva/forge';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { landCommand } from './index.ts';
import { decideLandStep, stepOf } from './steps.ts';

const config =
  'land:\n  - match: { origin: dependency, update: [patch, minor] }\n    action: merge\n';
const verified: Gate[] = [{ name: 'tolva/verify', conclusion: 'success' }];
const self = pullDetails({ mergeability: 'behind', createdAt: '2026-11-10T00:00:00Z' });

interface Other {
  pull: Partial<PullRequestDetails>;
  checks: Gate[];
}

const other = (pull: Partial<PullRequestDetails> = {}, checks = verified): Other => ({
  pull: { number: 3, headSha: 'o'.repeat(40), createdAt: '2026-11-01T00:00:00Z', ...pull },
  checks,
});

async function land(others: Other[]) {
  const numbers = [5, ...others.map((each) => each.pull.number ?? 3)];
  const details = (n: number) =>
    n === 5 ? self : pullDetails(others.find((each) => each.pull.number === n)?.pull);
  const gates = (sha: string) => others.find((each) => each.pull.headSha === sha)?.checks;
  const forge = fakeForge({
    openPullRequests: vi.fn(async () =>
      numbers.map((number) => ({
        number,
        headSha: details(number).headSha,
        headRef: 'x',
        draft: false,
      })),
    ),
    pullRequest: vi.fn(async (n: number) => details(n)),
    checks: vi.fn(async (sha: string) => gates(sha) ?? verified),
  });
  const io = fakeIo({ '/work/.tolva/config.yml': config });
  const code = await run(['land', '5'], [landCommand(async () => forge)] as never, io);
  return { code, out: io.out.join('\n'), forge };
}

describe('stage:land merge train', () => {
  it.each([
    ['a merge-ready pull request', other()],
    ['an older behind pull request', other({ mergeability: 'behind' })],
    [
      'an older one being verified again',
      other({ mergeability: 'behind' }, [{ name: 'ci', conclusion: 'pending' }]),
    ],
    [
      'an older one whose verification is pending',
      other({ mergeability: 'unknown' }, [{ name: 'tolva/verify', conclusion: 'pending' }]),
    ],
  ])('queues a behind pull request behind %s', async (_name, ahead) => {
    const { code, out, forge } = await land([ahead]);
    expect(code).toBe(3);
    expect(out).toContain('queued (waiting in the merge train behind #3)');
    expect(forge.updateBranch).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing else is open', []],
    [
      'the others are newer',
      [other({ number: 7, createdAt: '2026-11-20T00:00:00Z', mergeability: 'behind' })],
    ],
    ['one failed verification', [other({}, [{ name: 'tolva/verify', conclusion: 'failure' }])]],
    ['one conflicts', [other({ mergeability: 'conflict' })]],
    ['one is a draft', [other({ draft: true })]],
    ['one no land rule allows', [other({ title: 'Bump vite from 6.0.0 to 7.0.0' })]],
    [
      'one needs a decision',
      [
        other({}, [
          { name: 'tolva/verify', conclusion: 'pending', description: 'tolva: needs a decision' },
        ]),
      ],
    ],
    [
      'one needs a decision on its check run',
      [
        other({}, [
          { name: 'tolva/verify', conclusion: 'pending', title: 'tolva: needs a decision' },
        ]),
      ],
    ],
    ['one never started verification', [other({}, [{ name: 'ci', conclusion: 'success' }])]],
  ])('updates the head of the line when %s', async (_name, others) => {
    const { out, forge } = await land(others);
    expect(out).toContain('updating');
    expect(forge.updateBranch).toHaveBeenCalledWith(5, self.headSha);
  });

  const newer = { number: 7, createdAt: '2026-11-20T00:00:00Z' };
  const running: Gate[] = [{ name: 'ci', conclusion: 'pending' }];

  it.each([
    [
      'blocked on its running required checks',
      other({ ...newer, mergeability: 'blocked' }, running),
    ],
    ['still computing mergeability', other({ ...newer, mergeability: 'unknown' }, running)],
    [
      'clean with tolva/verify pending',
      other({ ...newer, mergeability: 'clean' }, [{ name: 'tolva/verify', conclusion: 'pending' }]),
    ],
  ])(
    'keeps a newer head in flight first when it is being verified again, %s',
    async (_name, ahead) => {
      const { code, out, forge } = await land([ahead]);
      expect(code).toBe(3);
      expect(out).toContain('queued (waiting in the merge train behind #7)');
      expect(forge.updateBranch).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['blocked without running checks', other({ ...newer, mergeability: 'blocked' })],
    [
      'behind with CI still running on the old base',
      other({ ...newer, mergeability: 'behind' }, running),
    ],
  ])('updates the older one first when the newer one is %s', async (_name, ahead) => {
    const { out, forge } = await land([ahead]);
    expect(out).toContain('updating');
    expect(forge.updateBranch).toHaveBeenCalledWith(5, self.headSha);
  });

  it('names the pull request it waits behind in its result', async () => {
    const forge = await land([other()]);
    const io = fakeIo({ '/work/.tolva/config.yml': config });
    await run(['land', '5', '--json'], [landCommand(async () => forge.forge)] as never, io);
    expect(JSON.parse(io.out.join('\n')).result.ahead).toBe(3);
  });

  it('decides only the queued label for a queued snapshot', () => {
    const snapshot = {
      pull: self,
      verified: true,
      verifying: false,
      allowed: true,
      rule: 0,
      repairable: true,
      ahead: 3,
      head: 'h1',
      base: 'b1',
      labels: [],
    };
    expect(stepOf(snapshot)).toEqual({
      state: 'queued',
      reason: 'waiting in the merge train behind #3',
    });
    expect(decideLandStep(snapshot).action).toMatchObject({
      kind: 'label',
      payload: { progress: 'tolva:queued' },
    });
    expect(decideLandStep({ ...snapshot, labels: ['tolva:queued'] }).action).toBeUndefined();
  });
});
