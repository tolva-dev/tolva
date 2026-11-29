import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '../../forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../git.fixtures.ts';
import { fakeIo } from '../../io.fixtures.ts';
import { run } from '../../run.ts';
import { reviseCommand } from './index.ts';

const branch = 'tolva/improve/x';
const settings = [
  'revise:',
  '  fix: ["sed -i s/bad/good/ a.txt"]',
  '  lockfile: "echo regenerated > pnpm-lock.yaml"',
].join('\n');

async function repository(
  base: Record<string, string>,
  change: Record<string, string>,
  onMain?: Record<string, string>,
) {
  const repo = await repositoryWithRemote(base);
  repo.git('switch', '-q', '-c', branch);
  await writeFiles(repo.root, change);
  repo.git('commit', '-qam', 'change');
  repo.git('push', '-q', 'origin', branch);
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  if (onMain) {
    await writeFiles(repo.root, onMain);
    repo.git('add', '.');
    repo.git('commit', '-qm', 'main moved');
    repo.git('push', '-q', 'origin', 'main');
  }
  return { ...repo, head };
}

async function revise(
  root: string,
  head: string,
  pull: Parameters<typeof pullDetails>[0],
  options: { checks?: unknown[]; comments?: string[]; config?: string; argv?: string[] } = {},
) {
  const forge = fakeForge({
    pullRequest: vi.fn(async () =>
      pullDetails({ headSha: head, headRef: branch, author: 'tolva', ...pull }),
    ),
    checks: vi.fn(
      async () => (options.checks ?? [{ name: 'check', conclusion: 'failure' }]) as never,
    ),
    comments: vi.fn(async () => options.comments ?? []),
  });
  const io = fakeIo({ [`${root}/.tolva/config.yml`]: options.config ?? settings }, { cwd: root });
  const code = await run(
    ['stage:revise', '5', ...(options.argv ?? [])],
    [reviseCommand(async () => forge)] as never,
    io,
  );
  return { code, out: io.out.join('\n'), forge };
}

describe('stage:revise pushed repairs', () => {
  it('runs the fix commands on a failing pull request and pushes the result', async () => {
    const { root, head, git } = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' });
    const { code, out, forge } = await revise(root, head, {});
    expect(code).toBe(3);
    expect(out).toContain('push (applied fixes)');
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:a.txt`)).toBe('good');
    expect(git('log', '-1', '--format=%an %s', `origin/${branch}`)).toBe(
      'tolva fix: apply tolva revise fixes',
    );
    expect(vi.mocked(forge.comment).mock.calls[0]?.[1]).toContain(`<!-- tolva:revise ${head} -->`);
  });

  it('merges the base and regenerates a conflicting lockfile', async () => {
    const { root, head, git } = await repository(
      { 'pnpm-lock.yaml': 'v1\n', 'a.txt': 'ok\n' },
      { 'pnpm-lock.yaml': 'branch\n' },
      { 'pnpm-lock.yaml': 'main\n', 'b.txt': 'from main\n' },
    );
    const { out } = await revise(root, head, { mergeableState: 'dirty' });
    expect(out).toContain('merged the base and regenerated lockfiles');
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
    const { out, forge } = await revise(root, head, { mergeableState: 'dirty' });
    expect(out).toContain('conflict (conflicts in a.txt need a person)');
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:needs-human']);
  });

  it('stops after the attempt limit, and does not repeat an attempt on the same head', async () => {
    const { root, head } = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' });
    const tries = ['<!-- tolva:revise a -->', '<!-- tolva:revise b -->', '<!-- tolva:revise c -->'];
    const limited = await revise(root, head, {}, { comments: tries });
    expect(limited.out).toContain('escalate (attempt limit reached)');
    const repeated = await revise(root, head, {}, { comments: [`<!-- tolva:revise ${head} -->`] });
    expect(repeated.out).toContain('already revised this head');
  });

  it('does nothing without failures or fix commands, plans on --dry-run, and never pushes for people by default', async () => {
    const { root, head } = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' });
    expect((await revise(root, head, {}, { checks: [] })).out).toContain('nothing to repair');
    expect((await revise(root, head, {}, { config: '' })).out).toContain(
      'no revise.fix commands are configured',
    );
    expect((await revise(root, head, {}, { argv: ['--dry-run'] })).out).toContain(
      'planned  push tolva/improve/x',
    );
    const human = await revise(root, head, {
      headRef: 'feature',
      author: 'someone',
      mergeableState: 'dirty',
    });
    expect(human.out).toContain('tolva does not push to this author’s branch');
  });
});
