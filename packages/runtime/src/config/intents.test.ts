import { defaultIntentRules } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { Config } from './config.ts';
import { intentRules } from './intents.ts';

const config = (repo: Config['repo'], owner: Config['owner'] = undefined) => ({ repo, owner });

describe('intentRules', () => {
  it('is the default without configuration', () => {
    expect(intentRules(config(undefined))).toEqual(defaultIntentRules);
  });

  it('caps comments at the shared comment write limit and lowers trust per kind', () => {
    const rules = intentRules(
      config({ intents: { followup: 'drop' }, writes: { limits: { comment: 0 } } }),
    );
    expect(rules.limits).toEqual({ ...defaultIntentRules.limits, comment: 0 });
    expect(rules.policy.followup).toBe('drop');
  });

  it('never raises the comment cap above one per report', () => {
    const rules = intentRules(config(undefined, { writes: { limits: { comment: 5 } } }));
    expect(rules.limits.comment).toBe(1);
  });
});
