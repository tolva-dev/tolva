import { describe, expect, it } from 'vitest';
import { repositoryWithRemote, writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { revise } from './revise.fixtures.ts';

const learnBranch = 'tolva/learn/improve';
const test = `test: ${Array.from({ length: 14 }, () => 'true').join(' && ')}`;
const cut = test.lastIndexOf(' ', 60);
const base = ['improve:', '  wip: 6', '', 'revise:', `  ${test}`, ''].join('\n');
const onMain = base.replace('  wip: 6\n', '  wip: 6\n  budgets:\n    coverage: 2\n');
const learned = [
  'improve:',
  '  wip: 6',
  '  ignore:',
  '    - rule: coverage/lines',
  '      reason: closed',
  '',
  'revise:',
  `  ${test.slice(0, cut)}`,
  `    ${test.slice(cut + 1)}`,
  '',
].join('\n');

async function learnInConflict(change: string) {
  const repo = await repositoryWithRemote({ '.tolva/config.yml': base });
  repo.git('switch', '-q', '-c', learnBranch);
  await writeFiles(repo.root, { '.tolva/config.yml': change });
  repo.git('commit', '-qam', 'learn');
  repo.git('push', '-q', 'origin', learnBranch);
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  await writeFiles(repo.root, { '.tolva/config.yml': onMain });
  repo.git('commit', '-qam', 'main moved');
  repo.git('push', '-q', 'origin', 'main');
  return { ...repo, head };
}

describe("stage:revise on Learn's pull requests", () => {
  it('adds the ignore entries again on the new base instead of merging the text', async () => {
    const { root, head, git } = await learnInConflict(learned);
    const pull = { headRef: learnBranch, mergeability: 'conflict' as const };
    const { out } = await revise(root, head, pull, { checks: [] });
    expect(out).toContain('merged the base and resolved its conflicts');
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${learnBranch}:.tolva/config.yml`)).toBe(
      onMain
        .replace(
          '    coverage: 2\n',
          '    coverage: 2\n  ignore:\n    - rule: coverage/lines\n      reason: closed\n',
        )
        .trimEnd(),
    );
  });

  it('leaves a conflict to a person when the head changed more than the ignore list', async () => {
    const { root, head } = await learnInConflict(learned.replace('wip: 6', 'wip: 2'));
    const pull = { headRef: learnBranch, mergeability: 'conflict' as const };
    const { out } = await revise(root, head, pull, { checks: [] });
    expect(out).toContain('conflicts in .tolva/config.yml need a person');
  });
});
