import type { AgentKind, Intent } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { defaultIntentLimits, intentPolicy, screenIntents } from './intents.ts';

const comment: Intent = { kind: 'comment', body: 'b' };
const suppress: Intent = { kind: 'suppress', fingerprint: 'f', reason: 'noise' };
const decision: Intent = { kind: 'decision', question: 'q', options: ['a', 'b'] };
const followup: Intent = { kind: 'followup', title: 't', body: 'b' };
const all = [comment, suppress, decision, followup];

const kinds = (intents: readonly { kind: string }[]) => intents.map((intent) => intent.kind);

describe('screenIntents', () => {
  it.each<[AgentKind, Intent[], string[]]>([
    ['fix-signals', all, []],
    ['repair-tests', all, ['suppress']],
    ['resolve-conflicts', all, ['suppress']],
    ['refute', [comment, followup], ['comment', 'followup']],
    ['review', all, ['decision', 'followup']],
  ])('keeps what %s allows', (kind, intents, dropped) => {
    const screened = screenIntents(kind, intents);
    expect(kinds(screened.dropped)).toEqual(dropped);
    expect(screened.perform.length + screened.record.length).toBe(intents.length - dropped.length);
    expect(screened.dropped.every((each) => each.reason === `not allowed for ${kind}`)).toBe(true);
  });

  it('performs comments and records the rest by default', () => {
    const screened = screenIntents('fix-signals', all);
    expect(kinds(screened.perform)).toEqual(['comment']);
    expect(kinds(screened.record)).toEqual(['suppress', 'decision', 'followup']);
  });

  it.each<[string, unknown, string]>([
    ['a missing field', { kind: 'comment' }, 'comment'],
    ['an unknown kind', { kind: 'merge', body: 'b' }, 'merge'],
    ['no object', 'comment', 'unknown'],
  ])('drops %s as off the schema', (_, intent, kind) => {
    expect(screenIntents('fix-signals', [intent]).dropped).toEqual([
      { kind, reason: 'does not match the intent schema' },
    ]);
  });

  it('drops intents over the per-report limit', () => {
    const many = Array.from({ length: defaultIntentLimits.comment + 2 }, () => comment);
    const screened = screenIntents('repair-tests', many);
    expect(screened.perform).toHaveLength(defaultIntentLimits.comment);
    expect(screened.dropped).toEqual([
      { kind: 'comment', reason: 'over the limit of 1 per report' },
      { kind: 'comment', reason: 'over the limit of 1 per report' },
    ]);
  });

  it('records or drops what the policy lowers', () => {
    const policy = intentPolicy({ comment: 'record', followup: 'drop' });
    const screened = screenIntents('fix-signals', all, { policy, limits: defaultIntentLimits });
    expect(kinds(screened.perform)).toEqual([]);
    expect(kinds(screened.record)).toEqual(['comment', 'suppress', 'decision']);
    expect(screened.dropped).toEqual([
      { kind: 'followup', reason: 'dropped by the intent policy' },
    ]);
  });
});

describe('intentPolicy', () => {
  it('never raises a kind above the default', () => {
    expect(intentPolicy({ suppress: 'perform', comment: 'drop' })).toEqual({
      comment: 'drop',
      suppress: 'record',
      decision: 'record',
      followup: 'record',
    });
  });
});
