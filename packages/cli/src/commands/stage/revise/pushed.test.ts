import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { defaultRepairAgent } from './pushed.ts';
import { branch, repository, revise, settings } from './revise.fixtures.ts';

describe('stage:revise pushed repairs', () => {
  it('runs the fix commands on a failing pull request and pushes the result', async () => {
    const { root, head, git } = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' });
    const base = git('rev-parse', 'origin/main');
    const { code, out, forge } = await revise(root, head, {});
    expect(code).toBe(3);
    expect(out).toContain('push (applied fixes)');
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:a.txt`)).toBe('good');
    expect(git('log', '-1', '--format=%an %s', `origin/${branch}`)).toBe(
      'tolva fix: apply tolva revise fixes',
    );
    expect(vi.mocked(forge.comment).mock.calls[0]?.[1]).toContain(
      `<!-- tolva:revise ${head} base=${base} -->`,
    );
  });

  it.each(['tolva/improve/x', 'tolva/build/x', 'tolva/features/x'])(
    'never pushes to a fork branch named %s, even when people allow it',
    async (headRef) => {
      const config = `${settings}\n  push: [improve, build]`;
      const change = { 'a.txt': 'bad\n' };
      const { root, head } = await repository({ 'a.txt': 'ok\n' }, change, undefined, config);
      const pull = { headRef, headRepo: 'fork/r' };
      const fork = await revise(root, head, pull);
      expect(fork.out).toContain('nothing to repair');
      const conflict = await revise(root, head, { ...pull, mergeability: 'conflict' });
      expect(conflict.out).toContain('tolva does not push to this author’s branch');
      expect(fork.forge.comment).not.toHaveBeenCalled();
    },
  );

  it('merges the base and regenerates a conflicting lockfile', async () => {
    const { root, head, git } = await repository(
      { 'pnpm-lock.yaml': 'v1\n', 'a.txt': 'ok\n' },
      { 'pnpm-lock.yaml': 'branch\n' },
      { 'pnpm-lock.yaml': 'main\n', 'b.txt': 'from main\n' },
    );
    const { out } = await revise(root, head, { mergeability: 'conflict' });
    expect(out).toContain('merged the base and resolved its conflicts');
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:pnpm-lock.yaml`)).toBe('regenerated');
    expect(git('show', `origin/${branch}:b.txt`)).toBe('from main');
  });

  it('escalates source conflicts it cannot resolve', async () => {
    const { root, head } = await repository(
      { 'a.txt': 'ok\n' },
      { 'a.txt': 'branch\n' },
      { 'a.txt': 'main\n' },
    );
    const { out, forge } = await revise(root, head, { mergeability: 'conflict' });
    expect(out).toContain('conflict (conflicts in a.txt need a person)');
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:needs-human'], 'pull');
  });

  it('stops after the attempt limit, and does not repeat an attempt on the same head', async () => {
    const { root, head, git } = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' });
    const base = git('rev-parse', 'origin/main');
    const tries = ['<!-- tolva:revise a -->', '<!-- tolva:revise b -->', '<!-- tolva:revise c -->'];
    const limited = await revise(root, head, {}, { comments: tries });
    expect(limited.out).toContain('escalate (attempt limit reached)');
    const repeated = await revise(
      root,
      head,
      {},
      {
        comments: [`<!-- tolva:revise ${head} base=${base} -->`],
      },
    );
    expect(repeated.out).toContain('already revised this head');
  });

  it('does nothing without failures or fix commands, plans on --dry-run, and never pushes for people by default', async () => {
    const { root, head } = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' });
    expect((await revise(root, head, {}, { checks: [] })).out).toContain('nothing to repair');
    const bare = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' }, undefined, '');
    expect((await revise(bare.root, bare.head, {})).out).toContain(
      'neither revise.fix, revise.test, nor a repair agent is configured',
    );
    expect((await revise(root, head, {}, { argv: ['--dry-run'] })).out).toContain(
      'planned  push tolva/improve/x',
    );
    const human = await revise(root, head, {
      headRef: 'feature',
      author: 'someone',
      mergeability: 'conflict',
    });
    expect(human.out).toContain('tolva does not push to this author’s branch');
  });
});

describe('defaultRepairAgent', () => {
  const gemini = { name: 'gemini', run: vi.fn() };
  const runners = [{ id: 'gemini', command: 'gemini', create: () => gemini }];
  const context = (installed: boolean) =>
    ({
      config: { issues: [] },
      env: {},
      system: { commandExists: () => installed },
    }) as unknown as CommandContext;

  it.each([
    ['the picked reviewer', true, 'gemini'],
    ['none when no agent is on the PATH', false, undefined],
  ])('is %s', (_, installed, name) => {
    expect(defaultRepairAgent(context(installed), runners)?.name).toBe(name);
  });
});
