import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { community } from './index.ts';

describe('community module', () => {
  it('reports missing community files in open-source repositories only', async () => {
    const rules = async (files: Record<string, string>) =>
      (await signalsOf(community, files)).map((s) => s.rule);
    expect(
      await rules({ LICENSE: 'MIT', '.github/SECURITY.md': '', 'docs/CONTRIBUTING.md': '' }),
    ).toEqual([
      'community/code-of-conduct',
      'community/issue-templates',
      'community/pull-request-template',
    ]);
    expect(await rules({ 'src/a.ts': '' })).toEqual([]);
    const complete = {
      LICENSE: '',
      'SECURITY.md': '',
      'CONTRIBUTING.md': '',
      'CODE_OF_CONDUCT.md': '',
      '.github/ISSUE_TEMPLATE/bug.yml': '',
      '.github/PULL_REQUEST_TEMPLATE.md': '',
    };
    expect(await rules(complete)).toEqual([]);
  });
});
