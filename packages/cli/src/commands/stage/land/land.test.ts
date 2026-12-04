import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { landCommand } from './index.ts';
import type { LandSnapshot } from './snapshot.ts';
import { decideLandStep } from './steps.ts';

const mergeDependencies =
  'land:\n  - match: { origin: dependency, update: [patch, minor] }\n    action: merge\n';
const verified = [{ name: 'tolva/verify', conclusion: 'success' as const }];

async function land(
  overrides: Parameters<typeof pullDetails>[0] = {},
  options: { config?: string; checks?: typeof verified; argv?: string[] } = {},
) {
  const forge = fakeForge({
    pullRequest: vi.fn(async () => pullDetails(overrides)),
    checks: vi.fn(async () => options.checks ?? verified),
  });
  const io = fakeIo(
    options.config === undefined
      ? { '/work/.tolva/config.yml': mergeDependencies }
      : { '/work/.tolva/config.yml': options.config },
  );
  const code = await run(
    ['land', '5', ...(options.argv ?? [])],
    [landCommand(async () => forge)] as never,
    io,
  );
  return { code, out: io.out.join('\n'), err: io.err.join('\n'), forge };
}

describe('stage:land', () => {
  it('merges the verified head when a land rule allows it', async () => {
    const { code, out, forge } = await land();
    expect(code).toBe(0);
    expect(forge.merge).toHaveBeenCalledWith(
      5,
      'h'.repeat(40),
      'Merge pull request #5 from dependabot/npm_and_yarn/vite-7.4.2',
    );
    expect(out).toContain('merging (verified on the current base and allowed by a land rule)');
    expect(out).toContain('Merged as mmmmmmm');
  });

  it('shows the merge as tolva:merging and clears the label once merged', async () => {
    const { forge } = await land();
    expect(forge.ensureLabels).toHaveBeenCalledWith([
      expect.objectContaining({ name: 'tolva:merging' }),
    ]);
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:merging'], 'pull');
    expect(forge.removeLabel).toHaveBeenCalledWith(5, 'tolva:merging', 'pull');
  });

  it('never merges without a land rule, or for updates the rule does not cover', async () => {
    expect((await land({}, { config: '' })).out).toContain(
      'manual (no land rule allows tolva to merge this change)',
    );
    const major = await land({ title: 'Bump vite from 6.0.0 to 7.0.0' });
    expect(major.forge.merge).not.toHaveBeenCalled();
    expect(major.code).toBe(3);
  });

  it('waits for verification of the exact head', async () => {
    const { code, out, forge } = await land(
      {},
      { checks: [{ name: 'tolva/verify', conclusion: 'failure' as never }] },
    );
    expect(code).toBe(3);
    expect(out).toContain(`unverified (tolva/verify has not passed on hhhhhhh)`);
    expect(forge.merge).not.toHaveBeenCalled();
  });

  it('brings a moved base in instead of merging', async () => {
    const { out, forge } = await land({ mergeability: 'behind' });
    expect(forge.updateBranch).toHaveBeenCalledWith(5, 'h'.repeat(40));
    expect(forge.merge).not.toHaveBeenCalled();
    expect(out).toContain('updating');
  });

  it('escalates conflicts and blocked merges to a person', async () => {
    const human = { author: 'someone', headRef: 'feature' };
    const anyone = 'land:\n  - match: {}\n    action: merge\n';
    const conflict = await land({ mergeability: 'conflict', ...human }, { config: anyone });
    expect(conflict.forge.addLabels).toHaveBeenCalledWith(5, ['tolva:needs-human'], 'pull');
    expect(vi.mocked(conflict.forge.upsertComment).mock.calls[0]?.[2]).toContain(
      'conflicts with its base',
    );
    expect((await land({ mergeability: 'blocked' })).out).toContain(
      'the forge reports the merge as blocked',
    );
  });

  it('waits on conflicting dependency updates, which Revise asks their author to rebase', async () => {
    const { out, forge } = await land({ mergeability: 'conflict' });
    expect(out).toContain(
      'conflict (the pull request conflicts with its base; Revise asks its author to rebase)',
    );
    expect(forge.addLabels).not.toHaveBeenCalled();
  });

  it('waits on drafts and on mergeability GitHub has not computed yet', async () => {
    expect((await land({ draft: true })).out).toContain('draft');
    expect((await land({ mergeability: 'unknown' })).out).toContain('pending');
  });

  it('reports merge failures, and plans without acting on --dry-run', async () => {
    const forge = fakeForge({
      pullRequest: vi.fn(async () => pullDetails()),
      checks: vi.fn(async () => verified),
      merge: vi.fn(async () => ({ merged: false, message: 'Head branch was modified' })),
    });
    const io = fakeIo({ '/work/.tolva/config.yml': mergeDependencies });
    expect(await run(['land', '5'], [landCommand(async () => forge)] as never, io)).toBe(1);
    expect(io.out[0]).toContain('Merge failed: Head branch was modified');
    const dry = await land({}, { argv: ['--dry-run'] });
    expect(dry.forge.merge).not.toHaveBeenCalled();
    expect(dry.out).toContain('planned  merge #5');
  });

  it.each([
    ['tolva/improve/x', true],
    ['tolva/build/x', true],
    ['tolva/features/x', true],
    ['tolva/claim-cases-x', true],
  ])('never applies a tolva land rule to a fork branch named %s', async (headRef, tolvaOrigin) => {
    const tolva = 'land:\n  - match: { origin: [improve, build] }\n    action: merge\n';
    const pull = { author: 'someone', headRef, title: 'refactor: x' };
    const own = await land({ ...pull, headRepo: 'o/r' }, { config: tolva });
    const fork = await land({ ...pull, headRepo: 'fork/r' }, { config: tolva });
    expect(vi.mocked(own.forge.merge).mock.calls.length > 0).toBe(tolvaOrigin);
    expect(fork.forge.merge).not.toHaveBeenCalled();
    expect(fork.out).toContain('manual (no land rule allows tolva to merge this change)');
  });

  it('requires a pull request number', async () => {
    const io = fakeIo();
    expect(await run(['land'], [landCommand(async () => fakeForge())] as never, io)).toBe(2);
  });
});

describe('stage:land rules from areas and the owner', () => {
  it('merges documentation-only changes when an area rule allows it', async () => {
    const forge = fakeForge({
      pullRequest: vi.fn(async () => pullDetails({ author: 'someone', headRef: 'docs' })),
      checks: vi.fn(async () => verified),
      changedFiles: vi.fn(async () => ['docs/guide.md', 'README.md']),
    });
    const config =
      'areas:\n  docs: ["docs/**", "*.md"]\nland:\n  - match: { area: docs }\n    action: merge\n';
    const io = fakeIo({ '/work/.tolva/config.yml': config });
    expect(await run(['land', '5'], [landCommand(async () => forge)] as never, io)).toBe(0);
    expect(forge.merge).toHaveBeenCalled();
  });

  it('falls back to land rules in the owner configuration', async () => {
    const forge = fakeForge({
      pullRequest: vi.fn(async () => pullDetails()),
      checks: vi.fn(async () => verified),
    });
    const owner = 'land:\n  - match: { origin: dependency, update: patch }\n    action: merge\n';
    const io = fakeIo({ '/home/user/.config/tolva/config.yml': owner });
    expect(await run(['land', '5'], [landCommand(async () => forge)] as never, io)).toBe(0);
    expect(forge.changedFiles).not.toHaveBeenCalled();
  });
});

describe('stage:land as a reconcile pass', () => {
  it('drops the merge when the head moves between deciding and applying', async () => {
    const heads = ['h'.repeat(40), 'h'.repeat(40), 'n'.repeat(40)];
    const forge = fakeForge({
      pullRequest: vi.fn(async () => pullDetails({ headSha: heads.shift() ?? 'n'.repeat(40) })),
      checks: vi.fn(async () => verified),
    });
    const io = fakeIo({ '/work/.tolva/config.yml': mergeDependencies });
    expect(await run(['land', '5', '--json'], [landCommand(async () => forge)] as never, io)).toBe(
      3,
    );
    const { result } = JSON.parse(io.out.join('\n'));
    expect(result.pass).toMatchObject({ outcome: 'stale', reason: 'head moved to nnnnnnn' });
    expect(result.pass.digest).toHaveLength(16);
    expect(forge.merge).not.toHaveBeenCalled();
  });
});

describe('decideLandStep', () => {
  const snapshot = (overrides: Partial<LandSnapshot> = {}): LandSnapshot => ({
    pull: pullDetails(),
    verified: true,
    verifying: false,
    allowed: true,
    rule: 0,
    repairable: true,
    head: 'h1',
    base: 'b1',
    labels: [],
    ...overrides,
  });

  it.each([
    ['merge', snapshot(), 'merge', { head: 'h1', base: 'b1', labels: [] }],
    [
      'update',
      snapshot({ pull: pullDetails({ mergeability: 'behind' }) }),
      'update-base',
      { head: 'h1', base: 'b1', labels: [] },
    ],
    [
      'escalate',
      snapshot({ repairable: false, pull: pullDetails({ mergeability: 'conflict' }) }),
      'escalate',
      { head: 'h1', labels: [] },
    ],
  ])('%s expects the facts it decided on', (_name, input, kind, expected) => {
    expect(decideLandStep(input).action).toMatchObject({ kind });
    expect(decideLandStep(input).action?.expected).toEqual(expected);
  });

  it.each([
    ['unverified', snapshot({ verified: false })],
    ['not allowed', snapshot({ allowed: false })],
    ['draft', snapshot({ pull: pullDetails({ draft: true }) })],
  ])('decides nothing when %s', (_name, input) => {
    expect(decideLandStep(input).action).toBeUndefined();
  });
});

describe('stage:land reads the shared verdicts', () => {
  it.each([
    [
      'a verify decision',
      [{ name: 'tolva/verify', conclusion: 'pending', description: 'tolva: needs a decision' }],
      'deciding',
      'tolva/verify needs a decision from a person',
    ],
    [
      'a review decision',
      [
        ...verified,
        {
          name: 'tolva/review',
          conclusion: 'pending',
          description: 'tolva review: needs a decision',
        },
      ],
      'deciding',
      'tolva/review needs a decision from a person',
    ],
    [
      'a verify decision posted as a check run',
      [{ name: 'tolva/verify', conclusion: 'pending', title: 'tolva: needs a decision' }],
      'deciding',
      'tolva/verify needs a decision from a person',
    ],
    [
      'a review decision posted as a check run',
      [
        ...verified,
        { name: 'tolva/review', conclusion: 'pending', title: 'tolva review: needs a decision' },
      ],
      'deciding',
      'tolva/review needs a decision from a person',
    ],
    [
      'a running review',
      [...verified, { name: 'tolva/review', conclusion: 'pending' }],
      'pending',
      'tolva/review is still running',
    ],
    [
      'a failed review',
      [...verified, { name: 'tolva/review', conclusion: 'failure' }],
      'blocked',
      'tolva/review failed on this head',
    ],
  ])('waits on %s instead of merging', async (_name, checks, state, reason) => {
    const { code, out, forge } = await land({}, { checks: checks as never });
    expect(code).toBe(3);
    expect(out).toContain(`${state} (${reason})`);
    expect(forge.merge).not.toHaveBeenCalled();
  });

  it('merges when the review passed too', async () => {
    const { code, forge } = await land(
      {},
      { checks: [...verified, { name: 'tolva/review', conclusion: 'success' as const }] },
    );
    expect(code).toBe(0);
    expect(forge.merge).toHaveBeenCalled();
  });
});
