import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { reviseCommand } from './index.ts';

const head = 'h'.repeat(40);
const renovateBody =
  'Update vite\n\n- [ ] <!-- rebase-check -->If you want to rebase/retry this PR, check this box\n';

async function revise(
  overrides: Parameters<typeof pullDetails>[0],
  comments: string[] = [],
  argv: string[] = [],
) {
  const forge = fakeForge({
    pullRequest: vi.fn(async () => pullDetails(overrides)),
    comments: vi.fn(async () => comments),
  });
  const io = fakeIo();
  const code = await run(
    ['stage:revise', '5', ...argv],
    [
      reviseCommand(
        async () => forge,
        () => undefined,
      ),
    ] as never,
    io,
  );
  return { code, out: io.out.join('\n'), forge };
}

describe('stage:revise', () => {
  it('asks Dependabot to rebase a conflicting pull request once per head', async () => {
    const first = await revise({ mergeability: 'conflict' });
    expect(first.code).toBe(3);
    expect(first.forge.comment).toHaveBeenCalledWith(
      5,
      `@dependabot rebase\n\n<!-- tolva:revise ${head} -->\n\n<!-- tolva:own -->`,
      'pull',
    );
    const again = await revise({ mergeability: 'conflict' }, [
      `@dependabot rebase\n\n<!-- tolva:revise ${head} -->`,
    ]);
    expect(again.forge.comment).not.toHaveBeenCalled();
    expect(again.out).toContain('a rebase was already requested for this head');
  });

  it('ticks the rebase box of a conflicting Renovate pull request', async () => {
    const { forge } = await revise({
      mergeability: 'conflict',
      author: 'renovate[bot]',
      body: renovateBody,
    });
    const [, body] = vi.mocked(forge.updateBody).mock.calls[0] ?? [];
    expect(body).toContain('- [x] <!-- rebase-check -->');
    expect(body).toContain(`<!-- tolva:revise ${head} -->`);
  });

  it('leaves other authors and mergeable pull requests alone', async () => {
    const human = await revise({ mergeability: 'conflict', author: 'someone' });
    expect(human.out).toContain('tolva does not push to this author’s branch');
    expect(human.forge.comment).not.toHaveBeenCalled();
    expect((await revise({ mergeability: 'clean' })).out).toContain('nothing to repair (clean)');
  });

  it('plans without acting on --dry-run', async () => {
    const { forge, out } = await revise({ mergeability: 'conflict' }, [], ['--dry-run']);
    expect(forge.comment).not.toHaveBeenCalled();
    expect(out).toContain('planned  comment #5');
  });
});
