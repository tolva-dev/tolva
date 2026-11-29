import { pluginIssues } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import plugin, { dependabot } from './index.ts';

const pull = (author: string) => ({ author, headRef: 'dependabot/npm_and_yarn/x', body: '' });

describe('dependabot', () => {
  it('is a valid plugin with one bot', () => {
    expect(pluginIssues(plugin)).toEqual([]);
    expect(plugin.bots).toEqual([dependabot]);
  });

  it('owns the pull requests Dependabot opens', () => {
    expect(dependabot.owns(pull('dependabot[bot]'))).toBe(true);
    expect(dependabot.owns(pull('someone'))).toBe(false);
  });

  it('asks for a rebase with a comment', () => {
    expect(dependabot.rebase?.(pull('dependabot[bot]'))).toEqual({
      kind: 'comment',
      body: '@dependabot rebase',
      reason: 'conflicts with its base; asked Dependabot to rebase',
    });
  });
});
