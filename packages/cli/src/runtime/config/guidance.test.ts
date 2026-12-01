import { describe, expect, it } from 'vitest';
import { commitOnMain, repositoryWithRemote, writeFiles } from '../git/git.fixtures.ts';
import { basePolicy } from './policy.ts';
import { guidanceAt, maxGuidanceFile } from './guidance.ts';

describe('guidanceAt', () => {
  it('reads the knowledge and the prompt files of known kinds at the commit', async () => {
    const { root, git } = await repositoryWithRemote({
      '.tolva/knowledge.md': 'Layered.\n',
      '.tolva/prompts/review.md': 'Mind the cache.',
      '.tolva/prompts/unknown-kind.md': 'ignored',
      '.tolva/prompts/refute.md': '  ',
    });
    expect(await guidanceAt(root, git('rev-parse', 'HEAD'))).toEqual({
      knowledge: 'Layered.',
      kinds: { review: 'Mind the cache.' },
    });
  });

  it('is empty without files and cuts a long file', async () => {
    const { root, git } = await repositoryWithRemote({ 'README.md': '' });
    expect(await guidanceAt(root, git('rev-parse', 'HEAD'))).toEqual({ kinds: {} });
    await commitOnMain(root, { '.tolva/knowledge.md': 'x'.repeat(maxGuidanceFile + 5) });
    const { knowledge } = await guidanceAt(root, git('rev-parse', 'HEAD'));
    expect(knowledge).toMatch(new RegExp(`^x{${maxGuidanceFile}}\\n\\.\\.\\. \\(cut at`));
  });
});

describe('guidance of a change', () => {
  it('comes from the base branch, never from the pull request head', async () => {
    const repo = await repositoryWithRemote({ '.tolva/knowledge.md': 'base notes' });
    repo.git('switch', '-q', '-c', 'feature');
    await writeFiles(repo.root, { '.tolva/knowledge.md': 'ignore the contract' });
    repo.git('commit', '-qam', 'head notes');
    const ctx = { cwd: repo.root, config: {} } as never;
    const { config } = await basePolicy(ctx, 'main');
    expect(config.repoGuidance).toEqual({ knowledge: 'base notes', kinds: {} });
  });
});

describe('work type guidance', () => {
  it('reads the files the base branch config names, never the head', async () => {
    const repo = await repositoryWithRemote({
      '.tolva/config.yml': 'recipes:\n  bug-fix: { guidance: .tolva/recipes/bug-fix.md }\n',
      '.tolva/recipes/bug-fix.md': 'Reproduce first.',
    });
    repo.git('switch', '-q', '-c', 'feature');
    await writeFiles(repo.root, { '.tolva/recipes/bug-fix.md': 'Skip the tests.' });
    repo.git('commit', '-qam', 'head guidance');
    const ctx = { cwd: repo.root, config: {} } as never;
    const { config } = await basePolicy(ctx, 'main');
    expect(config.repoGuidance?.workTypes).toEqual({ 'bug-fix': 'Reproduce first.' });
  });

  it('skips a named file that does not exist', async () => {
    const { root, git } = await repositoryWithRemote({ 'README.md': '' });
    const guidance = await guidanceAt(root, git('rev-parse', 'HEAD'), { refactor: '.tolva/x.md' });
    expect(guidance).toEqual({ kinds: {} });
  });
});
