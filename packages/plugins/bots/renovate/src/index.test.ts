import { pluginIssues } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import plugin, { renovate } from './index.ts';

const pull = (body: string, author = 'renovate[bot]') => ({ author, headRef: 'renovate/x', body });

describe('renovate', () => {
  it('is a valid plugin with one bot', () => {
    expect(pluginIssues(plugin)).toEqual([]);
    expect(plugin.bots).toEqual([renovate]);
  });

  it('owns the pull requests Renovate opens', () => {
    expect(renovate.owns(pull(''))).toBe(true);
    expect(renovate.owns(pull('', 'someone'))).toBe(false);
  });

  it('ticks the rebase-check box, or cannot be asked without one', () => {
    expect(renovate.rebase?.(pull('- [ ] <!-- rebase-check -->Rebase'))).toEqual({
      kind: 'body',
      body: '- [x] <!-- rebase-check -->Rebase',
      reason: 'conflicts with its base; asked Renovate to rebase',
    });
    expect(renovate.rebase?.(pull('no checkbox'))).toBeUndefined();
  });

  it('watches every ecosystem once any Renovate configuration file exists', async () => {
    const fs = (files: Record<string, string>) => ({
      read: async (path: string) => files[path],
      glob: async () => Object.keys(files),
    });
    expect(await renovate.config?.covers(fs({ '.github/renovate.json': '{}' }))).toBe('all');
    expect(await renovate.config?.covers(fs({ 'package.json': '{}' }))).toBeUndefined();
  });
});
