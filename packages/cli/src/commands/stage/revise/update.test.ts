import { describe, expect, it, vi } from 'vitest';
import { branch, repository, revise, settings } from './revise.fixtures.ts';

const behindMain = () =>
  repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' }, { 'b.txt': 'fixed on main\n' });

describe('stage:revise brings the base into its own pull requests', () => {
  it('merges a moved base into a head it already revised, before any repair (#508)', async () => {
    const { root, head, git } = await behindMain();
    const base = git('rev-parse', 'origin/main');
    const comments = [
      `tolva revise (fix): the fixes changed nothing.\n\n<!-- tolva:revise ${head} -->`,
    ];
    const { code, out, forge } = await revise(root, head, {}, { comments, argv: ['--json'] });
    expect(code).toBe(3);
    expect(out).toContain('merged the base so the checks run against it');
    expect(JSON.parse(out).result).toMatchObject({ repair: 'push', behind: 1, checks: ['check'] });
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:b.txt`)).toBe('fixed on main');
    expect(git('show', `origin/${branch}:a.txt`)).toBe('bad');
    const [comment] = vi.mocked(forge.comment).mock.calls.map(([, body]) => body);
    expect(comment).toContain('tolva revise (update): merged the base');
    expect(comment).toContain('The branch was 1 commit behind `main`.');
    expect(comment).toContain('Failing checks: `check`.');
    expect(comment).toContain(`<!-- tolva:revise-update ${head} base=${base} -->`);
    expect(comment).not.toContain(`<!-- tolva:revise ${head}`);
  });

  it('tries a head the agent was blocked on again once the base moved (#462)', async () => {
    const { root, head, git } = await behindMain();
    const base = git('rev-parse', 'origin/main');
    const blocked = await revise(
      root,
      head,
      {},
      {
        comments: [`<!-- tolva:revise-blocked ${head} -->`],
      },
    );
    expect(blocked.out).toContain('merged the base so the checks run against it');
    const updated = `<!-- tolva:revise-update ${head} base=${base} -->`;
    const stillBlocked = await revise(
      root,
      head,
      {},
      {
        comments: [updated, `<!-- tolva:revise-blocked ${head} base=${base} -->`],
      },
    );
    expect(stillBlocked.out).toContain('the agent is blocked on this head');
  });

  it('repairs the head once this base is in, and counts no update as an attempt', async () => {
    const { root, head, git } = await behindMain();
    const base = git('rev-parse', 'origin/main');
    const comments = [`<!-- tolva:revise-update ${head} base=${base} -->`];
    const { out } = await revise(root, head, {}, { comments });
    expect(out).toContain('push (applied fixes)');
  });

  it('refreshes a green pull request only past revise.refreshBehind', async () => {
    const config = `${settings}\n  refreshBehind: 1`;
    const stale = await repository(
      { 'a.txt': 'ok\n' },
      { 'a.txt': 'bad\n' },
      { 'b.txt': 'main moved\n' },
      config,
    );
    const refreshed = await revise(stale.root, stale.head, {}, { checks: [] });
    expect(refreshed.out).toContain('merged the base so the checks run against it');
  });

  it('leaves a green pull request behind its base alone by default', async () => {
    const { root, head } = await behindMain();
    expect((await revise(root, head, {}, { checks: [] })).out).toContain('nothing to repair');
  });
});
